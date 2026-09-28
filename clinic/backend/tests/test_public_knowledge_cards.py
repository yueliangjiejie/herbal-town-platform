"""公开知识卡端点：建构期静态页生成的匿名数据出口。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_public_knowledge_cards_anonymous_and_shaped():
    from app.routers.town import BUILTIN_KNOWLEDGE_CANDIDATES

    r = client.get("/api/town/public/knowledge-cards")
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["notice"]
    assert isinstance(data["cards"], list)
    assert all(not item["id"].startswith("food-medicinal-") for item in data["cards"])
    pending_ids = {
        item["id"] for item in BUILTIN_KNOWLEDGE_CANDIDATES
        if not (item.get("review_status") == "approved" and item.get("reviewed_by") and item.get("reviewed_at"))
    }
    assert not (pending_ids & {item["id"] for item in data["cards"]})
    for card in data["cards"]:
        for key in ("id", "type", "title", "summary", "source", "reviewed_by", "reviewed_at"):
            assert card.get(key)
        assert card["review_status"] == "approved"
        assert "scopes" in card
    assert isinstance(data["scenes"], list) and data["scenes"]
    scene = data["scenes"][0]
    for key in ("id", "name", "description"):
        assert scene.get(key)
