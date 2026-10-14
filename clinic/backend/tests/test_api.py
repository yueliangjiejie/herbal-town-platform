import os
import json
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import yaml
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models import KnowledgeItem, TownCityAsset, TownEntryTicket, TownEntryTicketEvent, TownFoodMemory, TownModelCredential, TownModelCredentialAudit, TownSceneContent, TownShareCard, User
from sqlalchemy import delete, select
from app.services.model_credentials import ModelCredentialError, decrypt_api_key, test_connection as verify_model_connection
from app.services.city_assets import load_city_asset_files, normalize_city_asset, seed_city_assets

client = TestClient(app)

def token(username="admin"):
    response = client.post("/api/auth/login", json={"username": username, "password": "123456"})
    assert response.status_code == 200
    return response.json()["data"]["token"]

def test_public_share_card_requires_approved_sources_and_can_be_revoked():
    headers = {"Authorization": f"Bearer {token('user')}"}
    with SessionLocal() as db:
        owner = db.scalar(select(User).where(User.username == "user"))
        city = TownCityAsset(
            city_id="test-share-city", hometown="测试城", province="广西",
            width=64, height=64, tile_dim=32, tiles_w=2, tiles_h=2,
            walkable_json="[[1,1],[1,1]]", source_refs_json='["https://example.org/source"]',
            map_image="/town/assets/approved-test.png", asset_status=2,
            rights_status="approved", watermark_status="clear", fact_check_status="verified",
        )
        memory = TownFoodMemory(user_id=owner.id, hometown="测试城", title="家乡饮食记录",
                                story="学习地方饮食文化。", share_consent=1, status=2)
        db.add_all([city, memory])
        db.commit()
        db.refresh(memory)
        try:
            body = {"city_id": city.city_id, "memory_id": memory.id, "share_consent": True}
            assert client.post("/api/town/share-cards", json={**body, "share_consent": False}, headers=headers).status_code == 422
            created = client.post("/api/town/share-cards", json=body, headers=headers)
            assert created.status_code == 200
            slug = created.json()["data"]["slug"]
            assert owner.username not in slug
            page = client.get(f"/town/card/{slug}/")
            assert page.status_code == 200
            assert "og:image" in page.text and "家乡饮食记录" in page.text
            assert page.headers["cache-control"] == "no-store"
            assert client.get(f"/api/town/share-cards/{slug}").headers["cache-control"] == "no-store"
            memory.share_consent = 0
            db.commit()
            assert client.get(f"/api/town/share-cards/{slug}").status_code == 404
            memory.share_consent = 1
            db.commit()
            memory.status = 1
            db.commit()
            assert client.get(f"/api/town/share-cards/{slug}").status_code == 404
            cards = client.get("/api/town/share-cards", headers=headers).json()["data"]["items"]
            assert next(item for item in cards if item["slug"] == slug)["available"] is False
            memory.status = 2
            db.commit()
            city.asset_status = 1
            db.commit()
            assert client.get(f"/town/card/{slug}/").status_code == 404
            city.asset_status = 2
            db.commit()
            assert client.delete(f"/api/town/share-cards/{slug}", headers={"Authorization": f"Bearer {token('admin')}"}).status_code == 404
            assert client.delete(f"/api/town/share-cards/{slug}", headers=headers).status_code == 200
            assert client.get(f"/town/card/{slug}/").status_code == 404
        finally:
            db.query(TownShareCard).filter(TownShareCard.city_id == city.city_id).delete()
            db.delete(memory)
            db.delete(city)
            db.commit()

def signed_test_knowledge_card():
    return {
        "id": "test-classic-reading",
        "type": "classic",
        "title": "桂枝｜经方条文阅读方法",
        "summary": "测试用已审核资料：先区分原文—注家—医案，并逐项核对来源。",
        "source": "经方学习导读 · 版本、原文与医案需逐条核对",
        "source_ids": ["test-source-1"],
        "evidence_refs": [{"claim_id": "reading-method", "source_id": "test-source-1"}],
        "version": 1,
        "review_status": "approved",
        "reviewed_by": "test-reviewer",
        "reviewed_at": "2026-09-28T00:00:00Z",
        "evidence_complete": True,
        "scopes": ["classic"],
        "keywords": ["桂枝", "经方条文", "阅读方法"],
        "sections": [],
    }

def test_health_and_login():
    root = client.get("/", follow_redirects=False)
    assert root.status_code == 307
    assert root.headers["location"] == "http://127.0.0.1:3000/"
    health = client.get("/health").json()["data"]
    assert health["status"] in ("ok", "degraded")
    assert health["safety"]
    check_names = {c["name"] for c in health["checks"]}
    assert "database" in check_names
    assert "ollama" in check_names
    db_check = next(c for c in health["checks"] if c["name"] == "database")
    assert db_check["status"] == "ok"
    assert token()

def test_consultation_flow():
    headers = {"Authorization": f"Bearer {token('user')}"}
    created = client.post("/api/consultations", json={"chief_complaint": "这两天怕冷无汗"}, headers=headers).json()["data"]
    client.post(f"/api/consultations/{created['id']}/messages", json={"content": "口不渴，喜热饮"}, headers=headers)
    report = client.post(f"/api/consultations/{created['id']}/complete", headers=headers)
    assert report.status_code == 200
    assert "学习" in report.json()["data"]["safety_notice"]

def test_knowledge_and_safety():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.get("/api/knowledge/search?q=桂枝", headers=headers).json()["data"]
    assert result["items"]
    check = client.post("/api/compatibility/check", json={"herbs": ["甘草", "甘遂"]}, headers=headers).json()["data"]
    assert check["safe"] is False

def test_herbal_town_gateway_keeps_health_data_separate():
    headers = {"Authorization": f"Bearer {token('user')}"}
    scenes = client.get("/api/town/scenes", headers=headers).json()["data"]
    assert any(item["id"] == "clinic" for item in scenes)
    npcs = client.get("/api/town/npcs", headers=headers).json()["data"]
    assert len(npcs) == 6
    entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=headers).json()["data"]
    assert entry["context"]["health_data_shared"] is False
    assert "herbal-town" in entry["url"]

def test_town_learning_records_are_user_scoped_and_do_not_store_question():
    headers = {"Authorization": f"Bearer {token('user')}"}
    created = client.post("/api/town/learning-records", json={
        "city_id": "nanning", "npc_name": "李时珍",
        "knowledge_titles": ["桂枝知识卡"], "sources": ["已审核本草知识"],
    }, headers=headers)
    assert created.status_code == 200
    item = created.json()["data"]
    assert item["knowledge_titles"] == ["桂枝知识卡"]
    assert item["health_data_shared"] is False
    records = client.get("/api/town/learning-records", headers=headers).json()["data"]
    assert any(row["id"] == item["id"] for row in records["items"])
    assert "question" not in item

def test_npc_output_is_grounded_and_enters_reviewable_knowledge_loop(monkeypatch):
    card = signed_test_knowledge_card()
    monkeypatch.setattr("app.routers.town._approved_knowledge", lambda _db: [card])
    monkeypatch.setattr("app.routers.town_learning.APPROVED_KNOWLEDGE", [card])
    headers = {"Authorization": f"Bearer {token('user')}"}
    context = client.get("/api/town/knowledge-context", params={"scene_id": "classic-school", "keyword": "桂枝"}, headers=headers)
    assert context.status_code == 200
    grounded = context.json()["data"]["grounded_output"]
    assert grounded["generated"] is True
    assert grounded["knowledge_ids"]
    assert "不构成诊断" in grounded["safety_notice"]
    public_context = client.get("/api/town/knowledge-context", params={"scene_id": "classic-school", "keyword": "桂枝有哪些已审核的学习内容？"})
    assert public_context.status_code == 200
    assert public_context.json()["data"]["grounded_output"]["knowledge_ids"]
    created = client.post("/api/town/learning-records/knowledge-output-candidates", json={
        "city_id": "nanning", "npc_name": "李时珍", "title": grounded["title"],
        "output_text": grounded["text"], "knowledge_ids": grounded["knowledge_ids"],
    }, headers=headers)
    assert created.status_code == 200
    candidate = created.json()["data"]
    assert candidate["status"] == 0
    assert candidate["health_data_shared"] is False
    assert "question" not in candidate
    submitted = client.post(f"/api/town/learning-records/knowledge-output-candidates/{candidate['id']}/submit", headers=headers)
    assert submitted.status_code == 200
    assert submitted.json()["data"]["status"] == 1
    reviews = client.get("/api/reviews", headers={"Authorization": f"Bearer {token('admin')}"}).json()["data"]["items"]
    assert any(item["resource_type"] == "knowledge-output" and item["resource_id"] == candidate["id"] for item in reviews)

def test_realtime_knowledge_context_reuses_controlled_search_rules():
    query = {"scene_id": "classic-school", "keyword": "桂枝"}
    get_response = client.get("/api/town/knowledge-context", params=query)
    post_response = client.post("/api/town/knowledge-context", json=query)
    assert get_response.status_code == 200
    assert post_response.status_code == 200
    assert [item["title"] for item in post_response.json()["data"]["items"]] == [
        item["title"] for item in get_response.json()["data"]["items"]
    ]

    risk_response = client.post(
        "/api/town/knowledge-context",
        json={"scene_id": "herb-garden", "keyword": "突然胸痛"},
    )
    assert risk_response.status_code == 200
    assert risk_response.json()["data"]["risk"]["type"] == "critical"

def test_npc_output_never_generates_without_approved_evidence():
    headers = {"Authorization": f"Bearer {token('user')}"}
    context = client.get("/api/town/knowledge-context", params={"scene_id": "classic-school", "keyword": "不存在的草药"}, headers=headers)
    assert context.status_code == 200
    data = context.json()["data"]
    assert data["items"] == []
    assert data["grounded_output"] is None
    rejected = client.post("/api/town/learning-records/knowledge-output-candidates", json={
        "city_id": "nanning", "npc_name": "李时珍", "title": "无证据成果",
        "output_text": "这是一份没有证据的成果，不应保存为知识。", "knowledge_ids": ["not-approved"],
    }, headers=headers)
    assert rejected.status_code == 422

def test_canvas_npc_chat_uses_role_model_with_approved_evidence(monkeypatch):
    monkeypatch.setattr("app.routers.town._approved_knowledge", lambda _db: [signed_test_knowledge_card()])
    captured = {}
    def fake_completion(_db, messages, max_tokens):
        captured.update({"messages": messages, "max_tokens": max_tokens})
        return "已审核卡片中，可学习来源与版本。", {"provider": "test", "model": "test", "latency_ms": 1}
    monkeypatch.setattr("app.routers.town.active_completion", fake_completion)
    response = client.post("/api/town/npc-chat", json={"npc_id": "li-shizhen", "message": "经方条文阅读方法", "history": []})
    assert response.status_code == 200
    assert response.json()["data"]["model_generated"] is True
    assert response.json()["data"]["sources"] == ["经方学习导读 · 版本、原文与医案需逐条核对"]
    assert captured["max_tokens"] == 350
    assert "经方条文" in captured["messages"][0]["content"]
    assert "不要猜测访客当前城市的地标或区域名称" in captured["messages"][0]["content"]

def test_realtime_npc_autonomous_chat_uses_model_with_npc_framing(monkeypatch):
    captured = {}
    def fake_completion(_db, messages, max_tokens):
        captured.update({"messages": messages, "max_tokens": max_tokens})
        return "老药工，我们先核对一条来源，再去百草园看看。", {"provider": "test", "model": "test", "latency_ms": 1}
    monkeypatch.setattr("app.routers.town.active_completion", fake_completion)
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "li-shizhen",
        "message": "请自然开启本轮对话。",
        "history": [],
        "conversation_kind": "npc",
        "counterpart_name": "老药工",
        "message_type": "start",
    })
    data = response.json()["data"]
    assert response.status_code == 200
    assert data["model_generated"] is True
    assert "另一位小镇居民“老药工”" in captured["messages"][0]["content"]
    assert "不要把对方称为访客" in captured["messages"][0]["content"]

def test_canvas_npc_chat_degrades_to_grounded_output(monkeypatch):
    monkeypatch.setattr("app.routers.town._approved_knowledge", lambda _db: [signed_test_knowledge_card()])
    def unavailable(*_args, **_kwargs):
        raise ModelCredentialError("network", "无法连接模型服务")
    monkeypatch.setattr("app.routers.town.active_completion", unavailable)
    response = client.post("/api/town/npc-chat", json={"npc_id": "li-shizhen", "message": "经方条文阅读方法", "history": []})
    assert response.status_code == 200
    assert response.json()["data"]["degraded"] is True
    assert "原文—注家—医案" in response.json()["data"]["reply"]

def test_canvas_npc_chat_follow_up_reuses_previous_topic(monkeypatch):
    monkeypatch.setattr("app.routers.town._approved_knowledge", lambda _db: [signed_test_knowledge_card()])
    captured = {}
    def fake_completion(_db, messages, max_tokens):
        captured.update({"messages": messages, "max_tokens": max_tokens})
        return "上一轮内容来自审核知识卡。", {"provider": "test", "model": "test", "latency_ms": 1}
    monkeypatch.setattr("app.routers.town.active_completion", fake_completion)
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "li-shizhen", "message": "那应该怎么读呢？",
        "history": [
            {"role": "user", "text": "经方条文阅读方法"},
            {"role": "assistant", "text": "先区分原文、注家与后世医案。"},
        ],
    })
    assert response.status_code == 200
    assert "经方条文" in captured["messages"][0]["content"]
    assert captured["messages"][1]["content"] == "经方条文阅读方法"

def test_canvas_npc_chat_does_not_expand_index_only_evidence(monkeypatch):
    monkeypatch.setattr("app.routers.town.active_completion", lambda *_args, **_kwargs: (_ for _ in ()).throw(AssertionError("无证据时不应调用模型")))
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "li-shizhen", "message": "桂枝的来源是什么？", "history": [],
    })
    data = response.json()["data"]
    assert response.status_code == 200
    assert data["model_generated"] is False
    assert data["reason"] == "no_approved_evidence"
    assert data["sources"] == []

def test_canvas_npc_chat_does_not_answer_knowledge_without_evidence(monkeypatch):
    monkeypatch.setattr("app.routers.town.active_completion", lambda *_args, **_kwargs: (_ for _ in ()).throw(AssertionError("无证据时不应调用模型")))
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "seasonal-dietitian", "message": "夏天如何减肥？", "history": [],
    })
    data = response.json()["data"]
    assert response.status_code == 200
    assert data["model_generated"] is False
    assert data["reason"] == "no_approved_evidence"

def test_canvas_npc_chat_allows_natural_greeting_and_role_fallback(monkeypatch):
    def unavailable(*_args, **_kwargs):
        raise ModelCredentialError("network", "无法连接模型服务")
    monkeypatch.setattr("app.routers.town.active_completion", unavailable)
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "seasonal-dietitian", "message": "你好呀！", "history": [],
    })
    data = response.json()["data"]
    assert response.status_code == 200
    assert data["degraded"] is True
    assert "四时食坊" in data["reply"]
    assert "没有检索到" not in data["reply"]

def test_canvas_npc_chat_compound_greeting_uses_role_fallback(monkeypatch):
    monkeypatch.setattr(
        "app.routers.town.active_completion",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(ModelCredentialError("network", "模型不可用")),
    )
    response = client.post("/api/town/npc-chat", json={
        "npc_id": "li-shizhen", "message": "你好，请介绍一下你在小镇里能聊什么", "history": [],
    })
    data = response.json()["data"]
    assert response.status_code == 200
    assert data["degraded"] is True
    assert "本草书院" in data["reply"]
    assert "维护中" not in data["reply"]

def test_model_settings_are_admin_only_and_never_return_secret_values(monkeypatch):
    secret = "sk-" + "tp-TEST-ONLY-NOT-A-REAL-CREDENTIAL-1234"
    monkeypatch.setattr(
        "app.services.model_credentials._request_completion",
        lambda provider, model, api_key, messages, max_tokens: ("连接成功", 12),
    )
    with SessionLocal() as db:
        db.query(TownModelCredentialAudit).delete()
        db.query(TownModelCredential).delete()
        db.commit()
    denied = client.get(
        "/api/town/admin/model-settings",
        headers={"Authorization": f"Bearer {token('user')}"},
    )
    assert denied.status_code == 403
    allowed = client.get(
        "/api/town/admin/model-settings",
        headers={"Authorization": f"Bearer {token('admin')}"},
    )
    assert allowed.status_code == 200
    assert any(item["id"] == "tencent-token-plan" for item in allowed.json()["data"]["providers"])

    saved = client.put(
        "/api/town/admin/model-credentials",
        json={"provider": "tencent-token-plan", "model": "tc-code-latest", "api_key": secret},
        headers={"Authorization": f"Bearer {token('admin')}"},
    )
    assert saved.status_code == 200
    serialized = json.dumps(saved.json())
    assert secret not in serialized
    assert saved.json()["data"]["credentials"][0]["last_four"] == "1234"
    with SessionLocal() as db:
        credential = db.query(TownModelCredential).one()
        assert secret not in credential.secret_ciphertext
        assert decrypt_api_key(credential) == secret

    chat = client.post(
        "/api/town/npc-chat",
        json={"npc_id": "li-shizhen", "message": "你好", "history": []},
    )
    assert chat.status_code == 200
    assert chat.json()["data"]["model_generated"] is True

    removed = client.delete(
        "/api/town/admin/model-credentials/tencent-token-plan",
        headers={"Authorization": f"Bearer {token('admin')}"},
    )
    assert removed.status_code == 200
    assert removed.json()["data"]["credentials"] == []

def test_tencent_token_plan_uses_official_openai_compatible_endpoint(monkeypatch):
    captured = {}
    secret = "sk-" + "tp-TEST-ONLY-NOT-A-REAL-CREDENTIAL-5678"

    class Response:
        status_code = 200
        is_success = True

        @staticmethod
        def json():
            return {"choices": [{"message": {"content": "连接成功"}}]}

    class Client:
        def __init__(self, **kwargs):
            captured["client"] = kwargs

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, url, **kwargs):
            captured.update({"url": url, "request": kwargs})
            return Response()

    monkeypatch.setattr("app.services.model_credentials.httpx.Client", Client)
    result = verify_model_connection("tencent-token-plan", "glm-5.3-flash", secret)
    assert result["ok"] is True
    assert captured["url"] == "https://api.lkeap.cloud.tencent.com/plan/v3/chat/completions"
    assert captured["client"] == {"timeout": 90.0, "trust_env": False}
    assert captured["request"]["headers"]["Authorization"] == f"Bearer {secret}"
    assert captured["request"]["json"]["model"] == "glm-5.3-flash"

def test_model_provider_error_is_sanitized(monkeypatch):
    class Response:
        status_code = 401
        is_success = False

    class Client:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, _url, **_kwargs):
            return Response()

    monkeypatch.setattr("app.services.model_credentials.httpx.Client", Client)
    try:
        verify_model_connection(
            "tencent-token-plan",
            "tc-code-latest",
            "sk-" + "tp-TEST-ONLY-NOT-A-REAL-CREDENTIAL-9999",
        )
        assert False, "invalid credential should fail"
    except ModelCredentialError as exc:
        assert exc.category == "authentication"
        assert exc.public_message == "API Key 无效或已失效"

def test_town_map_tasks_progress_and_one_time_clinic_ticket():
    headers = {"Authorization": f"Bearer {token('user')}"}
    town_map = client.get("/api/town/map", headers=headers).json()["data"]
    assert len(town_map["scenes"]) == 5
    assert any(scene["map_position"]["x"] == 50 for scene in town_map["scenes"])
    npcs = client.get("/api/town/npcs", headers=headers).json()["data"]
    assert not any(npc["knowledge_cards"] for npc in npcs)
    tasks = client.get("/api/town/tasks", headers=headers).json()["data"]
    assert tasks["items"]
    task_id = tasks["items"][0]["id"]
    progress = client.post(f"/api/town/tasks/{task_id}/progress", json={"progress": 1}, headers=headers)
    assert progress.status_code == 200
    assert progress.json()["data"]["completed_count"] >= 1
    entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=headers).json()["data"]
    ticket = parse_qs(urlparse(entry["url"]).query)["ticket"][0]
    consumed = client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
    assert consumed.status_code == 200
    assert consumed.json()["data"]["health_data_shared"] is False
    assert client.post("/api/town/clinic-entry/consume", json={"ticket": ticket}).status_code == 410

def test_town_unit_progress_and_public_solar_term():
    headers = {"Authorization": f"Bearer {token('user')}"}
    tasks = client.get("/api/town/tasks", headers=headers).json()["data"]
    assert [unit["title"] for unit in tasks["units"]] == ["认百草", "识节气", "辨配伍", "读经方"]
    for item in tasks["items"]:
        assert client.post(f"/api/town/tasks/{item['id']}/progress", json={"progress": 0}, headers=headers).status_code == 200
    for task_id in ("herb-observation", "herb-source"):
        assert client.post(f"/api/town/tasks/{task_id}/progress", json={"progress": 1}, headers=headers).status_code == 200
    payload = client.get("/api/town/progress", headers=headers).json()["data"]
    herbs = next(unit for unit in payload["units"] if unit["id"] == "unit-herbs")
    assert herbs["completed"] is True
    assert herbs["completed_count"] == herbs["total_count"] == 2
    assert all(unit["completed"] is False for unit in payload["units"] if unit["id"] != "unit-herbs")
    solar = client.get("/api/town/public/solar-term")
    assert solar.status_code == 200
    solar_data = solar.json()["data"]
    assert solar_data["solar_term"]
    assert solar_data["timezone"] == "Asia/Shanghai"

def test_mini_program_town_handoff_reuses_user_identity_without_health_data():
    headers = {"Authorization": f"Bearer {token('user')}"}
    entry = client.post("/api/town/town-entry", headers=headers)
    assert entry.status_code == 200
    data = entry.json()["data"]
    assert "/town/canvas-town/" in data["url"]
    assert data["context"]["health_data_shared"] is False
    ticket = parse_qs(urlparse(data["url"]).query)["ticket"][0]
    consumed = client.post("/api/town/town-entry/consume", json={"ticket": ticket})
    assert consumed.status_code == 200
    consumed_data = consumed.json()["data"]
    assert consumed_data["token"]
    assert consumed_data["user"]["username"] == "user"
    assert consumed_data["health_data_shared"] is False
    assert client.post("/api/town/town-entry/consume", json={"ticket": ticket}).status_code == 410

def test_town_clinic_ticket_expiry_invalid_and_audit_events():
    headers = {"Authorization": f"Bearer {token('user')}"}
    entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=headers).json()["data"]
    ticket = parse_qs(urlparse(entry["url"]).query)["ticket"][0]
    with SessionLocal() as db:
        row = db.query(TownEntryTicket).order_by(TownEntryTicket.id.desc()).first()
        assert row is not None
        row.expires_at = datetime.utcnow() - timedelta(seconds=1)
        db.commit()
    expired = client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
    assert expired.status_code == 410
    assert expired.json()["msg"] == "医馆入口票据已过期"
    invalid = client.post("/api/town/clinic-entry/consume", json={"ticket": "invalid-ticket-value"})
    assert invalid.status_code == 410
    with SessionLocal() as db:
        event_types = {row.event_type for row in db.query(TownEntryTicketEvent).all()}
    assert {"issued", "consumed", "replayed", "expired", "invalid"}.issubset(event_types)

def test_town_city_profile_is_user_scoped_and_health_data_free():
    headers = {"Authorization": f"Bearer {token('user')}"}
    empty = client.get("/api/town/city-profile", headers=headers)
    assert empty.status_code == 200
    saved = client.put("/api/town/city-profile", json={"hometown": "景德镇", "province": "江西省", "style": "ancient-city", "landmarks": ["瓷都老街", "本草小院", "瓷都老街"]}, headers=headers)
    assert saved.status_code == 200
    data = saved.json()["data"]
    assert data["hometown"] == "景德镇"
    assert data["landmarks"] == ["瓷都老街", "本草小院"]
    assert data["health_data_shared"] is False

def test_town_food_memory_requires_review_before_public_and_blocks_claims():
    user_headers = {"Authorization": f"Bearer {token('user')}"}
    operator_headers = {"Authorization": f"Bearer {token('operator')}"}
    presets = client.get("/api/town/city-presets", headers=user_headers)
    assert presets.status_code == 200
    assert {item["hometown"] for item in presets.json()["data"]["items"]} == {"南宁市", "防城港市", "桂林市", "玉林市"}
    blocked = client.post("/api/town/food-memories", json={"hometown": "南宁市", "title": "治疗失眠药膳"}, headers=user_headers)
    assert blocked.status_code == 422
    created = client.post("/api/town/food-memories", json={"hometown": "南宁测试城", "province": "广西壮族自治区", "title": "外婆的八角鸡汤测试", "story": "逢节气回家一起做汤。", "ingredients": ["鸡肉", "八角"], "steps": "焯水后小火炖煮。", "share_consent": True}, headers=user_headers)
    assert created.status_code == 200
    memory_id = created.json()["data"]["id"]
    assert not any(item["id"] == memory_id for item in client.get("/api/town/food-memories/published", params={"hometown": "南宁测试城"}).json()["data"]["items"])
    assert client.post(f"/api/town/food-memories/{memory_id}/submit", headers=user_headers).status_code == 200
    pending = client.get("/api/town/food-memories", params={"status": 1}, headers=operator_headers).json()["data"]["items"]
    assert next(item for item in pending if item["id"] == memory_id)["agent_review"]["recommendation"] == "manual_review"
    assert not any(item["id"] == memory_id for item in client.get("/api/town/food-memories/published", params={"hometown": "南宁测试城"}).json()["data"]["items"])
    reviewed = client.post(f"/api/town/food-memories/{memory_id}/review", json={"decision": "approve", "comment": "内容为饮食记忆，无疗效宣称。"}, headers=operator_headers)
    assert reviewed.status_code == 200
    public_items = client.get("/api/town/food-memories/published").json()["data"]["items"]
    assert any(item["id"] == memory_id and item["title"] == "外婆的八角鸡汤测试" for item in public_items)
    province_data = client.get("/api/town/food-memories/published", params={"province": "广西壮族自治区"}).json()["data"]
    assert any(item["id"] == memory_id for item in province_data["items"])
    assert any(item["name"] == "广西壮族自治区" for item in province_data["provinces"])

def test_city_asset_bundle_is_validated_and_publish_is_gated():
    user_headers = {"Authorization": f"Bearer {token('user')}"}
    operator_headers = {"Authorization": f"Bearer {token('operator')}"}
    reset = client.post("/api/town/city-assets/fangchenggang/governance", json={"source_refs": [], "map_image": ""}, headers=operator_headers)
    assert reset.status_code == 200
    assets = client.get("/api/town/city-assets", headers=user_headers)
    assert assets.status_code == 200
    item = next(row for row in assets.json()["data"]["items"] if row["city_id"] == "fangchenggang")
    assert item["collision_available"] is True
    assert len(item["walkable"]) == 26
    assert item["public_ready"] is False
    assert item["map_image"] is None
    public_assets = client.get("/api/town/public/city-assets")
    assert public_assets.status_code == 200
    assert not any(row["city_id"] == "fangchenggang" for row in public_assets.json()["data"]["items"])
    governance = client.post("/api/town/city-assets/fangchenggang/governance", json={"rights_status": "approved", "watermark_status": "clear", "fact_check_status": "verified", "source_refs": ["https://example.com/fangchenggang"], "map_image": "/uploads/fangchenggang-approved.png"}, headers=operator_headers)
    assert governance.status_code == 200
    assert client.post("/api/town/city-assets/fangchenggang/submit", headers=operator_headers).status_code == 200
    reviewed = client.post("/api/town/city-assets/fangchenggang/review", json={"decision": "approve", "comment": "来源、版权与水印资料已核对"}, headers=operator_headers)
    assert reviewed.status_code == 200
    assert reviewed.json()["data"]["public_ready"] is True
    assert reviewed.json()["data"]["map_image"] == "/uploads/fangchenggang-approved.png"
    published = client.get("/api/town/public/city-assets").json()["data"]["items"]
    public_item = next(row for row in published if row["city_id"] == "fangchenggang")
    assert public_item["map_image"] == "/uploads/fangchenggang-approved.png"
    for internal_key in ("asset_status", "asset_status_label", "rights_status", "watermark_status", "fact_check_status", "publish_gate", "source_refs", "review_comment"):
        assert internal_key not in public_item

def test_city_asset_normalizer_supports_manifest_and_grid_bundles():
    assets = {asset["city_id"]: (asset, errors) for asset, _checksum, errors in load_city_asset_files()}
    assert set(assets) == {"nanning", "fangchenggang", "guilin", "yulin"}
    nanning, nanning_errors = assets["nanning"]
    assert nanning["source_format"] == "grid"
    assert nanning["tiles_w"] == 38
    assert nanning["tiles_h"] == 26
    assert nanning["features"]
    assert len(nanning["npc_spawns"]) == 7
    assert {npc["id"] for npc in nanning["npc_spawns"] if npc["name"] == "食养师"} == {"seasonal-dietitian"}
    assert nanning_errors == []
    fangchenggang, fangchenggang_errors = assets["fangchenggang"]
    assert fangchenggang["source_format"] == "grid"
    assert fangchenggang["tiles_w"] == 38
    assert fangchenggang["tiles_h"] == 26
    assert len(fangchenggang["npc_spawns"]) == 2
    assert fangchenggang_errors == []
    guilin = normalize_city_asset(Path(__file__).resolve().parents[3] / "docs/city-packs/guilin/guilin.compiled.candidate.json")
    assert {npc["id"] for npc in guilin["npc_spawns"] if npc["name"] == "食养师"} == {"seasonal-dietitian"}

def test_existing_city_npc_alias_is_corrected_without_resetting_review():
    with SessionLocal() as db:
        row = db.scalar(select(TownCityAsset).where(TownCityAsset.city_id == "nanning"))
        original, review_status = row.npc_spawns_json, row.asset_status
        spawns = json.loads(original)
        for npc in spawns:
            if npc["name"] == "食养师":
                npc["id"] = "city-npc-legacy"
        row.npc_spawns_json = json.dumps(spawns, ensure_ascii=False)
        db.commit()
        try:
            seed_city_assets(db)
            db.commit()
            db.refresh(row)
            assert {npc["id"] for npc in json.loads(row.npc_spawns_json) if npc["name"] == "食养师"} == {"seasonal-dietitian"}
            assert row.asset_status == review_status
        finally:
            row.npc_spawns_json = original
            db.commit()

def test_nanning_player_can_reach_all_collection_points():
    project_root = Path(__file__).resolve().parents[3]
    city = json.loads((project_root / "ai-town/public/canvas-town/cities/nanning.json").read_text(encoding="utf-8"))
    grid, tile_dim = city["walkable"], city["tileDim"]
    rows, cols = len(grid), len(grid[0])
    start = (city["player"]["startX"] // tile_dim, city["player"]["startY"] // tile_dim)
    queue, reachable = [start], {start}
    for x, y in queue:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            point = (x + dx, y + dy)
            if 0 <= point[0] < cols and 0 <= point[1] < rows and grid[point[1]][point[0]] == 1 and point not in reachable:
                reachable.add(point)
                queue.append(point)
    collection_points = {
        scene["name"]: (scene["x"] // tile_dim, scene["y"] // tile_dim)
        for zone in city["zones"].values()
        for scene in zone["scenes"]
    }
    assert len(collection_points) == 14
    assert {name for name, point in collection_points.items() if point not in reachable} == set()

def test_city_template_requires_fact_verification_before_publish():
    user_headers = {"Authorization": f"Bearer {token('user')}"}
    operator_headers = {"Authorization": f"Bearer {token('operator')}"}
    created = client.post("/api/town/city-templates", json={"hometown": "景德镇模板", "province": "江西省", "style": "ancient-city", "landmarks": ["古窑老街"]}, headers=user_headers)
    assert created.status_code == 200
    template_id = created.json()["data"]["id"]
    fact = client.post(f"/api/town/city-templates/{template_id}/facts", json={"fact_type": "landmark", "statement": "古窑老街是城市文化学习场景。", "source_url": "https://example.com/culture", "source_title": "城市文旅资料"}, headers=user_headers)
    assert fact.status_code == 200
    fact_id = fact.json()["data"]["id"]
    assert client.post(f"/api/town/city-templates/{template_id}/submit", headers=user_headers).status_code == 200
    assert client.post(f"/api/town/city-templates/{template_id}/review", json={"decision": "approve", "comment": "事实尚未核对"}, headers=operator_headers).status_code == 409
    verified = client.post(f"/api/town/city-templates/{template_id}/facts/{fact_id}/review", json={"decision": "verify", "comment": "来源可追溯"}, headers=operator_headers)
    assert verified.status_code == 200
    published = client.post(f"/api/town/city-templates/{template_id}/review", json={"decision": "approve", "comment": "通过"}, headers=operator_headers)
    assert published.status_code == 200
    assert published.json()["data"]["status"] == 2
    public_items = client.get("/api/town/city-templates/published", headers=user_headers).json()["data"]["items"]
    assert any(item["id"] == template_id for item in public_items)

def test_constitution_and_ppg():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.post("/api/constitutions/assess", json={"answers": {"qi_deficiency": 5, "balanced": 1, "yang_deficiency": 1, "yin_deficiency": 0, "damp_heat": 0}}, headers=headers).json()["data"]
    assert result["primary_type"] == "气虚质"
    samples = [0.1] * 50
    for second in range(10):
        samples.extend([0.1] * 8 + [0.4, 1.0, 0.55, 0.25] + [0.1] * 38)
    ppg = client.post("/api/ppg/analyze", json={"samples": samples, "sampling_rate": 50}, headers=headers)
    assert ppg.status_code == 200
    assert ppg.json()["data"]["heart_rate"] == 60
    assert "pulse_candidates" not in ppg.json()["data"]

def test_pulse_library_is_complete():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.get("/api/pulses", headers=headers).json()["data"]
    assert result["total"] == 28
    assert client.get("/api/pulses/滑脉", headers=headers).status_code == 200

def test_graph_shortest_path():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.post("/api/graph/path", json={"source_id": 1, "target_id": 4, "max_depth": 4}, headers=headers).json()["data"]
    assert result["found"] is True
    assert result["depth"] == 1

def test_graph_catalog_subgraph_and_named_paths():
    headers = {"Authorization": f"Bearer {token('user')}"}
    catalog = client.get("/api/graph/catalog", headers=headers).json()["data"]
    assert catalog["node_count"] == 113
    assert catalog["edge_count"] == 133
    assert "WorkBuddy" not in str(catalog)
    subgraph = client.get("/api/graph/subgraph", params={"entity_type": "Formula", "entity_name": "四逆汤", "depth": 2}, headers=headers).json()["data"]
    assert subgraph["found"] is True
    assert len(subgraph["nodes"]) == 23
    assert "WorkBuddy" not in str(subgraph)
    for source, target in [("桂枝汤", "太阳中风证"), ("麻黄汤", "太阳伤寒证"), ("四逆汤", "少阴阳虚证")]:
        path = client.post("/api/graph/path/by-name", json={"from_type": "Formula", "from_name": source, "to_type": "Syndrome", "to_name": target}, headers=headers).json()["data"]
        assert path["found"] is True
        assert path["depth"] == 1

def test_structured_tongue_observation_creates_review():
    headers = {"Authorization": f"Bearer {token('user')}"}
    response = client.post("/api/tongue-reports", json={"image_path": "", "observations": {"body_color": "不确定", "body_shape": "正常", "coating_color": "白", "coating_texture": "薄", "moisture": "润", "notes": "自然光下观察"}}, headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["observations"]["body_color"] == "不确定"
    assert "AI" in data["notice"]
    reviews = client.get("/api/reviews", headers={"Authorization": f"Bearer {token('doctor')}"}).json()["data"]["items"]
    assert any(item["resource_type"] == "tongue" and item["resource_id"] == data["id"] for item in reviews)

def test_normalized_formula_composition_has_no_invented_dose():
    headers = {"Authorization": f"Bearer {token('user')}"}
    response = client.get("/api/formulas/1/composition", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["composition"]
    assert all(item["dose"] is None for item in data["composition"])
    assert all("待" in item["role"] for item in data["composition"])

def test_report_exposes_evidence_and_missing_dimensions():
    headers = {"Authorization": f"Bearer {token('user')}"}
    created = client.post("/api/consultations", json={"chief_complaint": "怕冷无汗"}, headers=headers).json()["data"]
    report = client.post(f"/api/consultations/{created['id']}/complete", headers=headers).json()["data"]
    assert report["evidence_items"]
    assert report["missing_items"]
    assert 0 < report["evidence_completeness"] < 100

def test_insufficient_constitution_and_diagnosis_do_not_guess():
    headers = {"Authorization": f"Bearer {token('user')}"}
    constitution = client.post("/api/constitutions/assess", json={"answers": {"balanced": 5}}, headers=headers).json()["data"]
    assert constitution["status"] == "insufficient"
    created = client.post("/api/consultations", json={"chief_complaint": "最近有些不舒服"}, headers=headers).json()["data"]
    report = client.post(f"/api/consultations/{created['id']}/complete", headers=headers).json()["data"]
    assert "信息不足" in report["syndrome"]
    assert "0%" in report["counterevidence"]

def test_expanded_compatibility_rules():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.post("/api/compatibility/check", json={"herbs": ["甘草", "海藻"]}, headers=headers).json()["data"]
    assert result["safe"] is False

def test_contract_paths_match_runtime():
    contract = yaml.safe_load((Path(__file__).parents[2] / "contracts/openapi.yaml").read_text())
    runtime_paths = set(app.openapi()["paths"]) - {"/"}
    assert set(contract["paths"]) == runtime_paths
    assert isinstance(contract["paths"]["/api/consultations"]["get"]["parameters"], list)

def test_seasonal_challenge_intent_is_authenticated_and_idempotent():
    detail = client.get("/api/town/seasonal-challenge")
    assert detail.status_code == 200
    assert detail.json()["data"]["price_cents"] == 3900
    assert detail.json()["data"]["status"] == "intent_test"
    assert client.post("/api/town/seasonal-challenge/intent", json={"consent": True, "contact": "13800138000"}).status_code == 401

    headers = {"Authorization": f"Bearer {token('user')}"}
    assert client.post("/api/town/seasonal-challenge/intent", json={"consent": False, "contact": "13800138000"}, headers=headers).status_code == 422
    assert client.post("/api/town/seasonal-challenge/intent", json={"consent": True, "contact": "not-a-contact"}, headers=headers).status_code == 422
    first = client.post("/api/town/seasonal-challenge/intent", json={"consent": True, "contact": "Test@Example.com"}, headers=headers)
    second = client.post("/api/town/seasonal-challenge/intent", json={"consent": True, "contact": "13800138000"}, headers=headers)
    assert first.status_code == second.status_code == 200
    assert first.json()["data"]["intent_id"] == second.json()["data"]["intent_id"]
    assert first.json()["data"]["registered"] is True

    assert client.get("/api/town/seasonal-challenge/intents/summary", headers=headers).status_code == 403
    admin_headers = {"Authorization": f"Bearer {token('admin')}"}
    summary = client.get("/api/town/seasonal-challenge/intents/summary", headers=admin_headers)
    assert summary.status_code == 200
    assert summary.json()["data"]["intent_count"] >= 1
    contacts = client.get("/api/town/seasonal-challenge/intents", headers=admin_headers)
    assert contacts.status_code == 200
    assert any(item["contact"] == "13800138000" for item in contacts.json()["data"]["items"])

def test_town_scene_contents_are_database_backed_and_public():
    # 先把存量行统一归位为待审（模拟 20260924 迁移：未经审核人批准的行不得公开）
    with SessionLocal() as db:
        for row in db.scalars(select(TownSceneContent)).all():
            row.status = 1
        db.commit()
    unreviewed = client.get("/api/town/content/nanning")
    assert unreviewed.status_code == 200
    assert unreviewed.json()["data"]["total"] == 0
    # 审核"广西民族博物馆·壮乡食养馆"后恰好公开这一张
    admin_headers = {"Authorization": f"Bearer {token('admin')}"}
    reviewed = client.post("/api/town/content/nanning/jyiguan/0/review", json={"decision": "approve"}, headers=admin_headers)
    assert reviewed.status_code == 200
    data = client.get("/api/town/content/nanning").json()["data"]
    assert data["total"] == 1
    item = data["items"][0]
    assert item["status"] == 2
    assert item["dish_title"] and item["source"] and item["safety_notice"]
    assert item["clinic_entry"] is True

def test_new_city_scene_defaults_to_pending_review():
    with SessionLocal() as db:
        item = TownSceneContent(
            city_id="guilin", zone_id="candidate-test", scene_index=0,
            name="桂林候选点", summary="仅用于审核门禁测试",
        )
        db.add(item)
        db.flush()
        assert item.status == 1
        db.rollback()

def test_guilin_review_queue_is_seeded_without_publication():
    from app.services.town_scene_contents import GUILIN_SCENE_CATALOG, seed_town_scene_contents

    candidate_path = Path(__file__).resolve().parents[3] / "docs/city-packs/guilin/scene-content.candidate.json"
    candidates = json.loads(candidate_path.read_text(encoding="utf-8"))["items"]
    assert len(GUILIN_SCENE_CATALOG) == len(candidates) == 12
    with SessionLocal() as db:
        db.execute(delete(TownSceneContent).where(TownSceneContent.city_id == "guilin"))
        db.flush()
        seed_town_scene_contents(db)
        db.flush()
        rows = db.scalars(select(TownSceneContent).where(TownSceneContent.city_id == "guilin")).all()
        assert len(rows) == 12
        seeded = {(row.zone_id, row.scene_index): row for row in rows}
        for item in candidates:
            row = seeded[item["zone_id"], item["scene_index"]]
            assert (row.name, row.summary, row.dish_title, row.preparation) == (
                item["name"], item["summary"], item["dish_title"], item["preparation"])
            assert row.source.split("；") == item["source_ids"]
            assert row.art == item["art"]
            assert row.status == 1
        first = seeded["elephant-hill", 0]
        first.status = 2
        db.flush()
        seed_town_scene_contents(db)
        db.flush()
        assert first.status == 2
        assert client.get("/api/town/content/guilin").json()["data"]["total"] == 0
        db.rollback()

def test_guilin_content_stays_private_even_if_one_scene_is_approved():
    from app.routers.town_content import public_city_content

    with SessionLocal() as db:
        db.add(TownSceneContent(
            city_id="guilin", zone_id="candidate-test", scene_index=0,
            name="桂林候选点", summary="仅用于审核门禁测试", status=2,
        ))
        db.flush()
        result = public_city_content("guilin", db)
        assert result["data"]["total"] == 0
        db.rollback()

def test_town_scene_content_update_requires_operator():
    body = {
        "summary": "测试内容更新权限，不提供医疗建议。", "dish_title": "测试文化卡",
        "ingredients": ["测试食材"], "preparation": "仅用于测试。",
        "source": "测试来源", "safety_notice": "不构成医疗建议。", "art": "🍲",
    }
    user_headers = {"Authorization": f"Bearer {token('user')}"}
    operator_headers = {"Authorization": f"Bearer {token('operator')}"}
    assert client.put("/api/town/content/nanning/shuyuan/0", json=body, headers=user_headers).status_code == 403
    updated = client.put("/api/town/content/nanning/shuyuan/0", json=body, headers=operator_headers)
    assert updated.status_code == 200
    assert updated.json()["data"]["dish_title"] == "测试文化卡"
    assert updated.json()["data"]["status"] == 0
    admin_headers = {"Authorization": f"Bearer {token('admin')}"}
    reviewed = client.post("/api/town/content/nanning/shuyuan/0/review", json={"decision": "approve"}, headers=admin_headers)
    assert reviewed.status_code == 200
    assert reviewed.json()["data"]["status"] == 2

def test_npc_chat_risk_precheck_blocks_medical_queries_before_model():
    """纯游戏模式可以闲聊，但急症/孕产/剂量等诉求必须在进入模型前被拦截分流。"""
    response = client.post("/api/town/npc-chat", json={"npc_id": "seasonal-dietitian", "message": "孕妇能吃当归吗", "history": []})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["degraded"] is True
    assert data["reason"] == "risk_precheck"
    assert data["model_generated"] is False
    assert data["risk"]["redirect"] == "clinic"
    assert data["sources"] == []
    # 闲聊消息通过预检，进入既有模型/降级链路（reason 不再是 risk_precheck）
    casual = client.post("/api/town/npc-chat", json={"npc_id": "seasonal-dietitian", "message": "你好呀", "history": []})
    assert casual.status_code == 200
    assert casual.json()["data"]["reason"] != "risk_precheck"

def test_knowledge_delete_archives_instead_of_physical_delete():
    """删除接口必须归档留痕，不允许物理删除（AGENTS.md 版本纪律）。

    使用测试自建的条目做归档对象，避免污染共享测试库中图谱等测试依赖的数据。
    """
    headers = {"Authorization": f"Bearer {token('operator')}"}
    created = client.post("/api/knowledge", headers=headers, json={
        "item_type": "herb", "title": "归档测试用知识条目", "summary": "仅用于验证删除接口归档行为。",
        "content": "归档测试内容：不用于任何公开或 NPC 上下文。", "source": "测试",
    })
    assert created.status_code == 200, created.text
    item_id = created.json()["data"]["id"]
    response = client.delete(f"/api/knowledge/{item_id}", headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["archived"] is True
    with SessionLocal() as db:
        row = db.get(KnowledgeItem, item_id)
        assert row is not None
        assert row.status == 3

def test_complete_is_idempotent():
    headers = {"Authorization": f"Bearer {token('user')}"}
    item = client.post("/api/consultations", json={"chief_complaint": "怕冷无汗但无急症"}, headers=headers).json()["data"]
    first = client.post(f"/api/consultations/{item['id']}/complete", headers=headers)
    second = client.post(f"/api/consultations/{item['id']}/complete", headers=headers)
    assert first.status_code == second.status_code == 200
    assert first.json()["data"]["id"] == second.json()["data"]["id"]

def test_user_cannot_access_admin_users():
    response = client.get("/api/users", headers={"Authorization": f"Bearer {token('user')}"})
    assert response.status_code == 403

def test_upload_rejects_fake_image():
    response = client.post("/api/upload", files={"file": ("fake.png", b"not-an-image", "image/png")}, headers={"Authorization": f"Bearer {token('user')}"})
    assert response.status_code == 400


# ── CityPack v1 测试 ──────────────────────────────────────────────

def test_citypack_schema_endpoint():
    headers = {"Authorization": f"Bearer {token('user')}"}
    result = client.get("/api/town/citypack/schema", headers=headers).json()["data"]
    assert result["title"] == "CityPack v1"
    assert "schema_version" in result["properties"]


def test_citypack_validate_valid_pack():
    headers = {"Authorization": f"Bearer {token('user')}"}
    pack = {
        "schema_version": "1.0",
        "city_id": "test-city",
        "version": "1.0.0",
        "status": "draft",
        "city_info": {"name": "测试城", "province": "广西壮族自治区"},
        "collision": {
            "grid": [[1, 1, 1], [1, 0, 1], [1, 1, 1]],
            "walkable_value": 1,
            "spawn_points": [{"x": 0, "y": 0}],
        },
        "scenes": [{"id": "s1", "name": "场景1", "x": 0, "y": 0}],
        "npcs": [{"name": "NPC1", "x": 0, "y": 0}],
        "rights": {
            "map_status": "pending",
            "image_status": "pending",
            "font_status": "pending",
            "music_status": "pending",
            "watermark_status": "pending-removal",
        },
        "sources": [],
    }
    result = client.post("/api/town/citypack/validate", json=pack, headers=headers).json()["data"]
    assert result["valid"] is True
    assert result["errors"] == []


def test_citypack_validate_missing_fields():
    headers = {"Authorization": f"Bearer {token('user')}"}
    pack = {"schema_version": "0.9", "city_id": "bad"}
    result = client.post("/api/town/citypack/validate", json=pack, headers=headers).json()["data"]
    assert result["valid"] is False
    assert any("version" in e for e in result["errors"])
    assert any("status" in e for e in result["errors"])


def test_citypack_convert_existing_asset():
    headers = {"Authorization": f"Bearer {token('operator')}"}
    result = client.get("/api/town/citypack/nanning/convert", headers=headers).json()["data"]
    pack = result["pack"]
    assert pack["schema_version"] == "1.0"
    assert pack["city_id"] == "nanning"
    assert pack["city_info"]["name"] == "南宁"
    assert pack["collision"]["grid"]
    validation = result["validation"]
    assert validation["valid"] is True
    assert validation["pack_info"]["scene_count"] >= 0
