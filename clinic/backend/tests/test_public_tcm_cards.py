"""英文 TCM 科普卡端点：文化科普改编的匿名数据出口。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app
from app.routers.town import APPROVED_KNOWLEDGE

client = TestClient(app)


def test_public_tcm_cards_anonymous_and_shaped():
    r = client.get("/api/town/public/tcm-cards")
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["notice"]
    assert isinstance(data["cards"], list) and data["cards"]
    approved_ids = {card["id"] for card in APPROVED_KNOWLEDGE}
    for card in data["cards"]:
        for key in ("id", "base_id", "type", "title", "summary", "sections", "source"):
            assert card.get(key), card.get("id")
        # 证据链：英文卡必须能指回一张已审核中文卡
        assert card["base_id"] in approved_ids
        assert isinstance(card["sections"], list) and card["sections"]
        for section in card["sections"]:
            assert section.get("heading") and section.get("body")
