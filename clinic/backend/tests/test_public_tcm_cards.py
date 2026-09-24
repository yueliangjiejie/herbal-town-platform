"""英文 TCM 科普卡端点：文化科普改编的匿名数据出口（受来源审核门禁约束）。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_public_tcm_cards_gated_until_source_approved():
    """src-tcm-cards-en-v1 处于 pending_review：公开出口必须为空，并给出可解释降级。

    审核通过后（数据文件 status 改为 approved 并重启服务），此出口才允许返回卡片；
    届时每张卡必须能通过 base_id 指回一张已审核中文卡（见 git 历史版本的形状断言）。
    """
    r = client.get("/api/town/public/tcm-cards")
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["notice"]
    assert data["cards"] == []
    assert "审核" in data["notice"]
