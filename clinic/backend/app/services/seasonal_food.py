"""节气食养卡：知识目录经运营/管理员与老中医双重签核后编译进运行时，未签核卡不进入任何公开接口。

数据链路：knowledge/catalog/seasonal_food_24_terms.json（草稿）
→ knowledge/catalog/seasonal_food_review_decisions.json（人工签核）
→ scripts/compile_seasonal_food_cards.py（门禁编译）
→ data/seasonal_food_cards.json（本服务只读取这里的 approved 卡）。
"""

from __future__ import annotations

import json
from pathlib import Path

SEASONAL_CARDS_PATH = Path(__file__).resolve().parents[1] / "data" / "seasonal_food_cards.json"

PENDING_NOTICE = "当前节气的当令食养卡正在运营与老中医审核中，审核通过后才会在此展示；食养内容仅供参考，不构成诊断或处方建议。"


def load_seasonal_cards() -> list[dict]:
    try:
        payload = json.loads(SEASONAL_CARDS_PATH.read_text(encoding="utf-8"))
        return payload.get("cards") or []
    except (OSError, TypeError, ValueError):
        return []


SEASONAL_FOOD_CARDS = load_seasonal_cards()

# 与 food_medicinal_catalog 同一门禁口径：approved 且有人工签名才对外。
APPROVED_SEASONAL_FOOD_CARDS = [
    card for card in SEASONAL_FOOD_CARDS
    if card.get("status") == "approved" and card.get("reviewed_by") and card.get("reviewed_at")
]


def seasonal_card_for_term(term: str) -> dict | None:
    """返回当前节气的已审核食养卡（公开字段）；未签核卡一律返回 None。"""
    for card in APPROVED_SEASONAL_FOOD_CARDS:
        if card.get("term") == term:
            return {
                "id": card["id"],
                "term": card["term"],
                "title": card["title"],
                "summary": card["summary"],
                "foods": [item.get("name") for item in card.get("foods", []) if item.get("name")],
                "food_theme_traditional": card.get("food_theme_traditional"),
                "dish_name": (card.get("home_dish") or {}).get("name"),
                "safety_notice": card.get("safety_notice", ""),
                "source": card.get("source", ""),
                "version": card.get("version", 1),
                "review_status": "approved",
                "reviewed_by": card.get("reviewed_by"),
                "reviewed_at": card.get("reviewed_at"),
                "page_url": f"/town/knowledge/{card['id']}/",
            }
    return None
