"""把人工批准快照编译为网页端和小程序共用的食药物质知识卡。"""

from __future__ import annotations

import argparse
import json
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parents[2]
VERIFICATION = ROOT / "knowledge" / "catalog" / "food_medicinal_materials_106_verification.json"
REVIEWS = ROOT / "knowledge" / "catalog" / "food_medicinal_review_decisions.json"
OUTPUT = ROOT / "clinic" / "backend" / "app" / "data" / "food_medicinal_cards.json"
REQUIRED_REVIEW_FIELDS = (
    "official_title", "official_url", "pharmacopoeia_version", "origin",
    "medicinal_part", "material_form", "food_scope_confirmation",
    "review_comment", "reviewed_by", "reviewed_at",
)


def is_publishable_review(review: dict) -> bool:
    values = [review.get(field) for field in REQUIRED_REVIEW_FIELDS]
    fields_complete = all(value.strip() if isinstance(value, str) else value for value in values)
    parsed_url = urlparse(str(review.get("official_url") or "").strip())
    official_url = parsed_url.scheme == "https" and parsed_url.hostname == "ydz.chp.org.cn"
    reviewed_at = str(review.get("reviewed_at") or "").strip()
    try:
        datetime.fromisoformat(reviewed_at.replace("Z", "+00:00"))
        valid_review_date = True
    except ValueError:
        valid_review_date = False
    return (
        review.get("decision") == "approved"
        and review.get("reviewer_role") in {"admin", "doctor"}
        and fields_complete
        and official_url
        and valid_review_date
    )


def make_card(record: dict, review: dict) -> dict:
    name = record["name"]
    official_title = review["official_title"]
    return {
        "id": f"food-medicinal-{record['batch_id']}-{record['catalog_item_id'].rsplit(':', 1)[-1]}",
        "catalog_item_id": record["catalog_item_id"],
        "type": "herb",
        "title": f"{name}｜食药物质目录与药典核对卡",
        "summary": f"目录名称“{name}”经人工复核对应药典词条“{official_title}”。本卡用于身份、形态和食品范围学习，不提供功效、处方或剂量。",
        "keywords": list(dict.fromkeys([name, official_title, *record.get("query_names", []), "药食同源", "食药物质", "药典"])),
        "sections": [
            {"heading": "名称与基原", "body": f"目录名称：{name}。药典正式名称：{official_title}。人工复核的基原：{review['origin']}"},
            {"heading": "部位与形态边界", "body": f"药用/可食部位：{review['medicinal_part']}。形态边界：{review['material_form']}。鲜/干、生/制、果实/种子等差异不得因名称相近而自动合并。"},
            {"heading": "食品使用范围", "body": f"卫健委目录范围：{record['food_scope']}。人工复核记录：{review['food_scope_confirmation']}"},
            {"heading": "来源与审核说明", "body": f"药典版本：{review['pharmacopoeia_version']}。审核意见：{review['review_comment']}。具体条目链接收录在本卡来源字段中，便于再次复核。"},
            {"heading": "安全边界", "body": "目录身份和药典身份不等于个人用药授权。涉及症状、孕期、儿童、过敏、慢病、正在用药或剂量时，请交由合格专业人员复核。"},
        ],
        "source": f"{record['batch_label']} · {review['pharmacopoeia_version']}（{official_title}） · {review['official_url']}",
        "source_ids": [record["catalog_source_id"], "src-chinese-pharmacopoeia-official-site"],
        "official_entry": {"title": official_title, "entry_id": review.get("official_entry_id"), "url": review["official_url"]},
        "scopes": ["herb", "source", "ingredient"],
        "status": "approved",
        "version": 1,
        "reviewed_by": review["reviewed_by"],
        "reviewer_role": review["reviewer_role"],
        "reviewed_at": review["reviewed_at"],
        "review_basis": "human_evidence_review",
        "safety_notice": "仅用于目录、药典字段与食品文化学习，不构成诊断、处方、剂量或个体化用药建议。",
    }


def build_cards(verification: dict, review_snapshot: dict) -> list[dict]:
    records = {record["catalog_item_id"]: record for record in verification.get("records", [])}
    cards = []
    seen_review_ids = set()
    reviews = review_snapshot.get("reviews", [])
    for review in reviews:
        catalog_item_id = review.get("catalog_item_id")
        if catalog_item_id in seen_review_ids:
            raise ValueError(f"审核快照包含重复目录条目：{catalog_item_id or 'unknown'}")
        seen_review_ids.add(catalog_item_id)
        if catalog_item_id not in records:
            raise ValueError(f"审核快照引用了不存在的目录条目：{catalog_item_id}")
        if review.get("decision") not in {"approved", "in_review", "rejected"}:
            raise ValueError(f"审核快照包含无效结论：{catalog_item_id}")
        if review.get("decision") != "approved":
            continue
        if not is_publishable_review(review):
            raise ValueError(f"人工批准记录字段不完整或药典链接无效：{review.get('catalog_item_id', 'unknown')}")
        record = records[catalog_item_id]
        if not all(record.get(field) for field in ("name", "batch_id", "batch_label", "catalog_source_id", "food_scope")):
            raise ValueError(f"目录证据记录缺少名称、批次、来源或食品范围：{catalog_item_id}")
        cards.append(make_card(record, review))
    expected_count = review_snapshot.get("approved_count")
    actual_count = sum(review.get("decision") == "approved" for review in reviews)
    if expected_count is not None and expected_count != actual_count:
        raise ValueError(f"审核快照数量不一致：approved_count={expected_count}，实际批准记录={actual_count}")
    return cards


def review_decision_counts(reviews: list[dict]) -> dict[str, int]:
    return {decision: sum(review.get("decision") == decision for review in reviews) for decision in ("approved", "in_review", "rejected")}


def validate_complete_review_snapshot(verification: dict, review_snapshot: dict) -> None:
    expected = {record.get("catalog_item_id") for record in verification.get("records", [])}
    actual = [review.get("catalog_item_id") for review in review_snapshot.get("reviews", [])]
    if len(actual) != len(expected) or set(actual) != expected:
        raise ValueError("审核快照必须逐条包含 106 个目录条目的当前状态，不能漏项或重复")
    if review_snapshot.get("catalog_id") != verification.get("catalog_id"):
        raise ValueError("审核快照目录 ID 与核验目录不一致")
    if review_snapshot.get("catalog_version") != verification.get("catalog_version"):
        raise ValueError("审核快照目录版本与核验目录不一致")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reviews", type=Path, default=REVIEWS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    review_snapshot = json.loads(args.reviews.read_text(encoding="utf-8"))
    validate_complete_review_snapshot(verification, review_snapshot)
    cards = build_cards(verification, review_snapshot)
    decisions = review_snapshot.get("reviews", [])
    counts = review_decision_counts(decisions)
    expected_counts = review_snapshot.get("decision_counts")
    if expected_counts is not None and expected_counts != counts:
        raise ValueError("审核快照 decision_counts 与逐条结论不一致")
    try:
        review_source = str(args.reviews.relative_to(ROOT))
    except ValueError:
        review_source = str(args.reviews)
    payload = {
        "schema_version": "2.0",
        "catalog_id": verification["catalog_id"],
        "catalog_version": verification["catalog_version"],
        "source_verification": str(VERIFICATION.relative_to(ROOT)),
        "source_human_reviews": review_source,
        "status": "approved_subset" if cards else "awaiting_human_review",
        "approved_count": len(cards),
        "decision_counts": counts,
        "cards": cards,
    }
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"approved_count": len(cards), "output": str(args.output)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
