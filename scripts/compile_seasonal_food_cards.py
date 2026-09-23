#!/usr/bin/env python3
"""把经人工签核的节气食养卡编译进运行时数据文件。

知识层 knowledge/catalog/seasonal_food_24_terms.json（全部 pending_review 草稿）
+ 签核记录 knowledge/catalog/seasonal_food_review_decisions.json
→ 运行时 clinic/backend/app/data/seasonal_food_cards.json（仅含通过门禁的卡）。

门禁规则（对应 AGENTS.md：食养边界须老中医复核、事实由运营或管理员核对）：
同一张卡必须同时存在一条 role=doctor 与一条 role=operator|admin 的 approve 记录，
且每条记录都有 reviewed_by 与 YYYY-MM-DD 的 reviewed_at；缺任一条件即拒绝编译该卡。
status=superseded 的卡不参与编译。

用法：python3 scripts/compile_seasonal_food_cards.py [--cards 路径 --decisions 路径 --out 路径]（默认仓库内置路径）
"""
import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / "knowledge/catalog/seasonal_food_24_terms.json"
DECISIONS_PATH = ROOT / "knowledge/catalog/seasonal_food_review_decisions.json"
OUT_PATH = ROOT / "clinic/backend/app/data/seasonal_food_cards.json"

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _decision_valid(entry: dict) -> tuple[bool, str]:
    for field in ("card_id", "decision", "role", "reviewed_by", "reviewed_at"):
        if not entry.get(field):
            return False, f"决策记录缺少 {field}"
    if entry["decision"] not in ("approve", "reject"):
        return False, "decision 必须是 approve 或 reject"
    if entry["role"] not in ("doctor", "operator", "admin"):
        return False, "role 必须是 doctor/operator/admin"
    if not DATE_RE.match(str(entry["reviewed_at"])):
        return False, "reviewed_at 必须是 YYYY-MM-DD"
    if date.fromisoformat(str(entry["reviewed_at"])) > date.today():
        return False, "reviewed_at 不能是未来日期"
    return True, ""


def compile_cards(catalog_path: Path = CATALOG_PATH, decisions_path: Path = DECISIONS_PATH, out_path: Path = OUT_PATH) -> list[dict]:
    catalog = json.loads(Path(catalog_path).read_text(encoding="utf-8"))
    decisions = json.loads(Path(decisions_path).read_text(encoding="utf-8")).get("decisions", [])
    cards_by_id = {card["id"]: card for card in catalog["cards"]}

    approve_roles: dict[str, set[str]] = {}
    signers: dict[str, list[str]] = {}
    latest_date: dict[str, str] = {}
    for entry in decisions:
        ok, reason = _decision_valid(entry)
        if not ok:
            raise SystemExit(f"签核记录不合法：{reason}：{entry}")
        card_id = entry["card_id"]
        if card_id not in cards_by_id:
            raise SystemExit(f"签核记录指向不存在的卡：{card_id}")
        if entry["decision"] != "approve":
            continue
        approve_roles.setdefault(card_id, set()).add(entry["role"])
        signers.setdefault(card_id, []).append(f"{entry['reviewed_by']}({entry['role']})")
        latest_date[card_id] = max(latest_date.get(card_id, ""), str(entry["reviewed_at"]))

    compiled = []
    for card in catalog["cards"]:
        if card.get("status") == "superseded":
            continue
        card_id = card["id"]
        roles = approve_roles.get(card_id, set())
        if not roles:
            continue
        if "doctor" not in roles or not (roles & {"operator", "admin"}):
            raise SystemExit(
                f"{card_id} 签核不完整：需要 doctor 与 operator/admin 双重 approve，"
                f"当前角色为 {sorted(roles)}"
            )
        foods = card.get("foods") or []
        dish = card.get("home_dish") or {}
        sections = []
        if foods:
            sections.append({"heading": "当令食材（传统食俗）", "body": "、".join(
                f"{item['name']}（{item['note']}）" for item in foods if item.get("name"))})
        if dish.get("name"):
            sections.append({"heading": "家常做法（文化记录）", "body": f"{dish['name']}：{dish.get('method', '')}"})
        sections.append({"heading": "安全提示", "body": card.get("safety_notice", "")})
        compiled.append({
            "id": card_id,
            "term": card["term"],
            "type": "seasonal-food",
            "title": card["title"],
            "summary": card["summary"],
            "source": "传统节气食俗整理 · 项目节气食养卡 · 节气日期：src-solar-terms-2026",
            "source_ids": card.get("source_ids", []),
            "scopes": card.get("scopes", ["seasonal-food", "ingredient", "allergy-warning"]),
            "keywords": [card["term"], *[item["name"] for item in foods if item.get("name")]],
            "food_theme_traditional": card.get("food_theme_traditional"),
            "foods": foods,
            "home_dish": dish,
            "sections": sections,
            "version": card.get("version", 1),
            "status": "approved",
            "review_status": "approved",
            "reviewed_by": "；".join(signers[card_id]),
            "reviewed_at": latest_date[card_id],
            "review_basis": "运营/管理员事实核对 + 老中医食养边界复核（见 knowledge/catalog/seasonal_food_review_decisions.json）",
            "safety_notice": card.get("safety_notice", ""),
        })

    payload = {
        "schema_version": "1.0",
        "catalog_id": catalog["catalog_id"],
        "status": "approved_subset" if compiled else "awaiting_human_review",
        "approved_count": len(compiled),
        "notice": "本文件由 scripts/compile_seasonal_food_cards.py 生成，请勿手工编辑；只有经 doctor+operator/admin 双签核的卡才会出现。服务端只读取本文件中的 approved 卡。",
        "cards": compiled,
    }
    Path(out_path).write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已写入 {out_path}：{len(compiled)}/{len(catalog['cards'])} 张卡通过双签核门禁。")
    return compiled


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="编译经双签核的节气食养卡到运行时数据文件")
    parser.add_argument("--cards", default=str(CATALOG_PATH))
    parser.add_argument("--decisions", default=str(DECISIONS_PATH))
    parser.add_argument("--out", default=str(OUT_PATH))
    args = parser.parse_args()
    try:
        compile_cards(Path(args.cards), Path(args.decisions), Path(args.out))
    except SystemExit as exc:
        print(exc, file=sys.stderr)
        raise
