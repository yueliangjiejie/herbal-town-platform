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


def sync_food_medicinal_catalog(db) -> int:
    """幂等同步：仅人工签名卡进入 status=2，其余目录记录保持待审核。"""
    from sqlalchemy import select
    from app.models import KnowledgeItem

    created = 0
    for card in APPROVED_FOOD_MEDICINAL_CARDS:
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
    approved_titles = {card["title"] for card in APPROVED_FOOD_MEDICINAL_CARDS}
    for card in FOOD_MEDICINAL_CARDS:
        if card["title"] in approved_titles:
            continue
        row = db.scalar(select(KnowledgeItem).where(KnowledgeItem.title == card["title"]))
        if row is not None:
            row.status = 0
    # 把未通过直接匹配的项目保留在基础库的待审核队列，供运营继续处理；
    # 这些记录没有进入 APPROVED_KNOWLEDGE，也不会进入 NPC 上下文。
    try:
        verification = json.loads(VERIFICATION_PATH.read_text(encoding="utf-8"))
    except (OSError, TypeError, ValueError):
        verification = {"records": []}
    for record in verification.get("records", []):
        if record.get("review_status") == "approved":
            continue
        title = f"{record['name']}｜食药物质目录待复核"
        row = db.scalar(select(KnowledgeItem).where(KnowledgeItem.title == title))
        if row is None:
            db.add(KnowledgeItem(
                item_type="herb",
                title=title,
                summary=f"目录名称“{record['name']}”尚未完成官方药典身份/形态核对：{record.get('review_reason', '待复核')}",
                content=json.dumps({"review_status": "pending_review", "record": record}, ensure_ascii=False),
                source="；".join([record.get("catalog_source_id", ""), "src-chinese-pharmacopoeia-official-site"]),
                status=0,
                version=1,
                created_by=None,
            ))
            created += 1
    return created
