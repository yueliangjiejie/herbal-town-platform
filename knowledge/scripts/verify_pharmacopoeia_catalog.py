"""逐条核验食药物质目录与国家药典委员会公开数据库的身份信息。

只保存检索证据元数据，不复制药典词条全文。该脚本用于生成审核工作底稿，
不会自行把未匹配、别名不确定或缺少药典字段的条目设为 approved。
"""

from __future__ import annotations

import argparse
from datetime import date
import html
import json
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any


API_BASE = "https://ydz.chp.org.cn/front-api"
BOOK_ID = 1
DIRECTORY_ID = 9
CATALOG_PATH = Path(__file__).resolve().parents[1] / "catalog" / "food_medicinal_materials_106.json"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "catalog" / "food_medicinal_materials_106_verification.json"

# 目录使用的括号/鲜品/俗名不是药典检索词时，只允许在这里声明已知对应关系；
# 这些关系仍以人工复核为准，脚本不会把“相似名称”当作自动等同。
KNOWN_ALIASES: dict[str, list[str]] = {
    "龙眼肉（桂圆）": ["龙眼肉"],
    "杏仁（甜、苦）": ["甜杏仁", "苦杏仁"],
    "枣（大枣、酸枣、黑枣）": ["大枣", "酸枣", "黑枣"],
    "姜（生姜、干姜）": ["生姜", "干姜"],
    "桔红": ["橘红", "化橘红"],
    "鲜白茅根": ["白茅根"],
    "鲜芦根": ["芦根"],
    "紫苏": ["紫苏叶"],
    "紫苏籽": ["紫苏子"],
    "槐米": ["槐花"],
    "橘皮": ["陈皮"],
    "黑胡椒": ["胡椒"],
    "藿香": ["广藿香"],
    "西红花（藏红花）": ["西红花"],
    "肉苁蓉（荒漠）": ["肉苁蓉"],
    "益智仁": ["益智"],
}


def normalize_title(value: str) -> str:
    value = html.unescape(re.sub(r"<[^>]+>", "", value or ""))
    return re.sub(r"\s+", "", value).strip()


def get_json(path: str) -> dict[str, Any]:
    payload = _curl_json("GET", path)
    if payload.get("code") != 200:
        raise RuntimeError(f"official api failed: {path}: {payload.get('msg')}")
    return payload


def post_json(path: str, data: dict[str, Any]) -> dict[str, Any]:
    payload = _curl_json("POST", path, data)
    if payload.get("code") != 200:
        raise RuntimeError(f"official api failed: {path}: {payload.get('msg')}")
    return payload


def _curl_json(method: str, path: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
    command = [
        "/usr/bin/curl", "-sS", "-L", "--fail", "--retry", "1", "--retry-all-errors",
        "--retry-delay", "1", "--max-time", "30", "-H", "Accept: application/json",
    ]
    if method == "POST":
        command.extend([
            "-H", "Content-Type: application/json;charset=utf-8", "-X", "POST",
            "--data", json.dumps(data or {}, ensure_ascii=False),
        ])
    command.append(f"{API_BASE}/{path}")
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            completed = subprocess.run(command, check=True, capture_output=True, text=True, timeout=30)
            return json.loads(completed.stdout)
        except (OSError, subprocess.SubprocessError, json.JSONDecodeError) as error:
            last_error = error
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"official api connection failed after retries: {last_error}")


def load_directory() -> dict[str, dict[str, Any]]:
    payload = _curl_json("GET", "children?bookId=1&directoryId=9")
    data = payload.get("data") or {}
    candidates = {}
    for result in data.get("children") or []:
        if result.get("type") != "entry":
            continue
        title = normalize_title(str(result.get("title") or ""))
        if not title or not result.get("id"):
            continue
        candidates[title] = {
            "entry_id": result.get("id"),
            "title": title,
            "page_num": result.get("pageNum"),
            "source_url": f"https://ydz.chp.org.cn/#/item?bookId={BOOK_ID}&entryId={result.get('id')}",
        }
    return candidates


def pharmacopeia_candidates(directory: dict[str, dict[str, Any]], titles: list[str]) -> list[dict[str, Any]]:
    candidates = []
    for title in titles:
        result = directory.get(title)
        if not result:
            continue
        candidates.append(
            {
                **result,
            }
        )
    return candidates


def inspect_entry(entry_id: int) -> dict[str, Any]:
    entry = (get_json(f"entry/{entry_id}").get("data") or {})
    content = str(entry.get("htmlContent") or "")
    plain = html.unescape(re.sub(r"<[^>]+>", "", content))
    headings = {heading: f"【{heading}】" in plain or f"〔{heading}〕" in plain for heading in ("性状", "鉴别", "炮制", "贮藏")}
    return {
        "has_source_paragraph": bool(plain.strip()),
        "headings_present": headings,
        "official_title": entry.get("title"),
        "official_pinyin_title": entry.get("pinyinTitle"),
        "official_e_title": entry.get("eTitle"),
        "official_page_num": entry.get("pageNum"),
        "official_part_titles": [part.strip() for part in str(entry.get("partTitle") or "").split(",") if part.strip()],
    }


def flatten_catalog(catalog: dict[str, Any]) -> list[dict[str, str]]:
    items = []
    for batch in catalog["batches"]:
        for position, name in enumerate(batch["items"], start=1):
            items.append({
                "catalog_item_id": f"{catalog['catalog_id']}:{batch['batch_id']}:{position:02d}",
                "name": name,
                "batch_id": batch["batch_id"],
                "batch_label": batch["label"],
                "catalog_source_id": batch["source_id"],
                "food_scope": batch["food_scope"],
            })
    return items


def verify_item(item: dict[str, str], directory: dict[str, dict[str, Any]], details_by_id: dict[int, dict[str, Any]]) -> dict[str, Any]:
    name = item["name"]
    query_names = [name] + KNOWN_ALIASES.get(name, [])
    exact = [directory[name]] if name in directory else []
    alias_matches = [directory[alias] for alias in KNOWN_ALIASES.get(name, []) if alias in directory]
    selected = exact[0] if exact else (alias_matches[0] if alias_matches else None)

    evidence: dict[str, Any] = {
        **item,
        "official_database": "中华人民共和国药典：2020年版．一部",
        "checked_at": date.today().isoformat(),
        "query_names": query_names,
        "candidate_matches": pharmacopeia_candidates(directory, query_names),
        "match_type": "exact" if exact else ("declared_alias" if alias_matches else "none"),
        "automated_match_status": "needs_human_review",
        "review_status": "pending_review",
        "review_reason": "未找到可直接对应的药材和饮片词条。",
    }
    if selected:
        evidence.update(selected)
        details = details_by_id.get(int(selected["entry_id"]), {"request_failed": True})
        evidence["detail"] = details
        has_identity_fields = (
            details.get("has_source_paragraph")
            and details.get("headings_present", {}).get("性状")
        )
        if exact and has_identity_fields:
            evidence["automated_match_status"] = "exact_match"
            evidence["review_reason"] = "官方平台药材和饮片词条名称直接匹配，且详情含来源、性状字段；这是人工审核候选，不等于批准。"
        elif alias_matches:
            evidence["review_reason"] = "官方平台有声明别名词条，但目录名称与药典标题不完全一致；需人工确认食用目录形态与药典基原/部位后再批准。"
        elif details.get("request_failed"):
            evidence["review_reason"] = "已命中官方目录标题，但词条详情请求失败，需重试后再批准。"
        else:
            evidence["review_reason"] = "已命中官方词条，但药典详情缺少目录身份审核所需字段。"
    return evidence


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    items = flatten_catalog(catalog)
    directory = load_directory()
    selected_ids = {
        int(directory[name]["entry_id"])
        for item in items
        for name in [item["name"]] + KNOWN_ALIASES.get(item["name"], [])
        if name in directory
    }
    details_by_id: dict[int, dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(inspect_entry, entry_id): entry_id for entry_id in sorted(selected_ids)}
        for future in as_completed(futures):
            entry_id = futures[future]
            try:
                details_by_id[entry_id] = future.result()
            except Exception as error:
                details_by_id[entry_id] = {"request_failed": True, "error": str(error)}
    records = []
    for item in items:
        try:
            records.append(verify_item(item, directory, details_by_id))
        except Exception as error:  # 网络失败必须落为待复核记录，而不是批准
            records.append({
                **item,
                "official_database": "中华人民共和国药典：2020年版．一部",
                "checked_at": date.today().isoformat(),
                "query_names": [item["name"]] + KNOWN_ALIASES.get(item["name"], []),
                "candidate_matches": [],
                "match_type": "request_failed",
                "automated_match_status": "needs_human_review",
                "review_status": "pending_review",
                "review_reason": f"官方平台请求失败，需重试核验：{error}",
            })
    payload = {
        "catalog_id": catalog["catalog_id"],
        "catalog_version": catalog["version"],
        "official_database": "中华人民共和国药典：2020年版．一部",
        "official_platform": "https://ydz.chp.org.cn/",
        "official_directory_endpoint": "https://ydz.chp.org.cn/front-api/children?bookId=1&directoryId=9",
        "checked_at": date.today().isoformat(),
        "review_policy": "自动 exact match 只形成审核候选，106 条均保持 pending_review；只有人工补齐来源、基原、部位、形态、食品边界、审核人和审核时间后，才可进入批准快照。鉴别、炮制、贮藏等字段按官方词条实际情况记录，不因缺少某一栏目而臆补。",
        "records": records,
        "summary": {
            "total": len(records),
            "exact_match": sum(record["automated_match_status"] == "exact_match" for record in records),
            "needs_human_review": sum(record["automated_match_status"] != "exact_match" for record in records),
            "pending_review": sum(record["review_status"] == "pending_review" for record in records),
        },
    }
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload["summary"], ensure_ascii=False))
    for record in records:
        if record["automated_match_status"] != "exact_match":
            print(f"PENDING\t{record['name']}\t{record['review_reason']}")


if __name__ == "__main__":
    main()
