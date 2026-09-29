"""受官方药典目录核验的食药物质卡：数据库与小镇 NPC 共用同一编译产物。"""

from __future__ import annotations

import json
from pathlib import Path


CARDS_PATH = Path(__file__).resolve().parents[1] / "data" / "food_medicinal_cards.json"
VERIFICATION_PATH = Path(__file__).resolve().parents[4] / "knowledge" / "catalog" / "food_medicinal_materials_106_verification.json"


def load_food_medicinal_cards() -> list[dict]:
    try:
        payload = json.loads(CARDS_PATH.read_text(encoding="utf-8"))
        return payload.get("cards") or []
    except (OSError, TypeError, ValueError):
        return []


FOOD_MEDICINAL_CARDS = load_food_medicinal_cards()
APPROVED_FOOD_MEDICINAL_CARDS = [
    card for card in FOOD_MEDICINAL_CARDS
    if card.get("status") == "approved" and card.get("reviewed_by") and card.get("reviewed_at")
]


def current_approved_food_medicinal_cards(db) -> list[dict]:
    """A compiled card remains public only while its exact human review is current."""
    from sqlalchemy import select
    from app.models import FoodMedicinalReview, User

    reviews = {row.catalog_item_id: row for row in db.scalars(select(FoodMedicinalReview)).all()}
    cards = []
    for card in APPROVED_FOOD_MEDICINAL_CARDS:
        row = reviews.get(card.get("catalog_item_id"))
        if not row or row.decision != "approved" or not row.reviewed_at:
            continue
        if row.reviewed_at.isoformat() != card.get("reviewed_at"):
            continue
        reviewer = db.get(User, row.reviewer_id) if row.reviewer_id else None
        if reviewer and reviewer.role in {"admin", "doctor"}:
            cards.append(card)
    return cards


def sync_food_medicinal_catalog(db) -> int:
    """幂等同步：仅人工签名卡进入 status=2，其余目录记录保持待审核。"""
    from sqlalchemy import select
    from app.models import KnowledgeItem

    created = 0
    published_cards = current_approved_food_medicinal_cards(db)
    for card in published_cards:
        title = card["title"]
        row = db.scalar(select(KnowledgeItem).where(KnowledgeItem.title == title))
        content = json.dumps({"sections": card["sections"], "official_entry": card["official_entry"], "safety_notice": card["safety_notice"]}, ensure_ascii=False)
        if row is None:
            db.add(KnowledgeItem(
                item_type="herb",
                title=title,
                summary=card["summary"],
                content=content,
                source="；".join(card["source_ids"]),
                status=2,
                version=card["version"],
                created_by=None,
            ))
            created += 1
        else:
            row.summary = card["summary"]
            row.content = content
            row.source = "；".join(card["source_ids"])
            row.status = 2
            row.version = card["version"]
    approved_titles = {card["title"] for card in published_cards}
    for card in APPROVED_FOOD_MEDICINAL_CARDS:
        if card["title"] in approved_titles:
            continue
        row = db.scalar(select(KnowledgeItem).where(KnowledgeItem.title == card["title"]))
        if row is not None:
            row.status = 0
    # 自动精确匹配只是人工审核候选，106 条全部保留为 status=0；
    # 只有携带审核人和审核时间的编译卡才会在上方变为 status=2。
    try:
        verification = json.loads(VERIFICATION_PATH.read_text(encoding="utf-8"))
    except (OSError, TypeError, ValueError):
        verification = {"records": []}
    for record in verification.get("records", []):
        title = f"{record['name']}｜食药物质目录待人工复核"
        row = db.scalar(select(KnowledgeItem).where(KnowledgeItem.title == title))
        if row is None:
            db.add(KnowledgeItem(
                item_type="herb",
                title=title,
                summary=f"目录名称“{record['name']}”尚未完成人工证据审核：{record.get('review_reason', '待复核')}",
                content=json.dumps({"review_status": "pending_review", "automated_verification": record}, ensure_ascii=False),
                source="；".join([record.get("catalog_source_id", ""), "src-chinese-pharmacopoeia-official-site"]),
                status=0,
                version=1,
                created_by=None,
            ))
            created += 1
    return created
