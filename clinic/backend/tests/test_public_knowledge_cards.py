"""公开知识卡端点：建构期静态页生成的匿名数据出口。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_public_knowledge_cards_anonymous_and_shaped():
    r = client.get("/api/town/public/knowledge-cards")
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["notice"]
    assert isinstance(data["cards"], list) and data["cards"]
    assert all(not item["id"].startswith("food-medicinal-") for item in data["cards"])
    card = data["cards"][0]
    for key in ("id", "type", "title", "summary", "source"):
        assert card.get(key)
    # 不暴露内部字段
    assert "scopes" in card
    ginger = next(item for item in data["cards"] if item["id"] == "herb-ginger-processing")
    assert len(ginger["sections"]) >= 4
    assert "怎么保存" in "".join(section["heading"] for section in ginger["sections"])
    assert ginger["review_status"] == "approved"
    assert isinstance(data["scenes"], list) and data["scenes"]
    scene = data["scenes"][0]
    for key in ("id", "name", "description"):
        assert scene.get(key)
