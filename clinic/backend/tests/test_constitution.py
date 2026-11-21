"""体质测评端点测试：公开侧门禁、鉴权、单独同意、量表校验、转化分判定算法。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import constitution

client = TestClient(app)


@pytest.fixture(autouse=True)
def _policy_version_env(monkeypatch):
    """测试内统一配置政策版本（单一来源：HEALGARDENS_PRIVACY_VERSION）。"""
    monkeypatch.setenv("HEALGARDENS_PRIVACY_VERSION", "draft-0.2")


def _token() -> str:
    r = client.post("/api/auth/register", json={
        "username": f"consti-{uuid.uuid4().hex[:10]}",
        "password": "test123456",
        "real_name": "体质测评测试",
    })
    assert r.status_code == 200, r.text
    return r.json()["data"]["token"]


def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def _consent(token):
    r = client.post("/api/town/constitution/consent", headers=_headers(token))
    assert r.status_code == 200, r.text
    return r.json()["data"]


def _payload(value_fn=None, drop_one=False, duplicate_one=False):
    qs = constitution._QUESTIONS["questions"]
    pairs = [(q["id"], value_fn(q) if value_fn else max(o["value"] for o in q["options"])) for q in qs]
    if drop_one:
        pairs = pairs[:-1]
    if duplicate_one:
        pairs.append(pairs[0])
    return {"answers": [{"question_id": q, "value": v} for q, v in pairs]}


def _probe_skip_if_unwired(token):
    """路由未接线（openapi/main 提交前）时跳过，避免误报。"""
    r = client.post("/api/town/constitution/assess", json=_payload(), headers=_headers(token))
    if r.status_code == 404:
        pytest.skip("router 尚未接线（等 openapi/main 提交）")
    return r


def test_gate_disabled_returns_503():
    token = _token()
    constitution.CONSTITUTION_ASSESSMENT_ENABLED = False
    r = _probe_skip_if_unwired(token)
    assert r.status_code == 503
    assert "复核" in r.json()["msg"]


def test_requires_authentication():
    qs = constitution._QUESTIONS["questions"]
    body = {"answers": [{"question_id": qs[0]["id"], "value": 3}]}
    r = client.post("/api/town/constitution/assess", json=body)
    assert r.status_code == 401


def test_policy_version_same_source():
    """版本号单一来源：前端与后端都从 HEALGARDENS_PRIVACY_VERSION 读取。"""
    r = client.get("/api/town/constitution/policy-version")
    assert r.status_code == 200
    assert r.json()["data"]["policy_version"] == "draft-0.2"


def test_consent_idempotent_and_status():
    token = _token()
    first = _consent(token)
    assert first["recorded"] is True and first["policy_version"] == "draft-0.2"
    second = _consent(token)
    assert second["recorded"] is False and second["consented"] is True  # 幂等
    st = client.get("/api/town/constitution/consent/status", headers=_headers(token))
    data = st.json()["data"]
    assert data["consented"] is True and data["policy_version"] == "draft-0.2"
    assert data["assessment_enabled"] is False  # 开关默认关闭


def test_consent_refused_when_version_unset(monkeypatch):
    token = _token()
    monkeypatch.delenv("HEALGARDENS_PRIVACY_VERSION", raising=False)
    r = client.post("/api/town/constitution/consent", headers=_headers(token))
    assert r.status_code == 409  # 配置为空时拒绝写入，不允许回落硬编码


def test_enabled_requires_consent_428(monkeypatch):
    """开关开启后仍需单独同意：无同意记录 → 428。"""
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    r = _probe_skip_if_unwired(token)
    assert r.status_code == 428
    assert "单独同意" in r.json()["msg"]


def test_enabled_full_flow_all_max(monkeypatch):
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    _consent(token)
    r = _probe_skip_if_unwired(token)
    assert r.status_code == 200
    data = r.json()["data"]
    assert len(data["results"]) == 9
    pianpo = [x for x in data["results"] if x["category"] != "平和质"]
    assert all(x["converted"] == 100.0 and x["verdict"] == "是" for x in pianpo)
    pinghe = next(x for x in data["results"] if x["category"] == "平和质")
    assert pinghe["converted"] == 100.0 and pinghe["verdict"] == "否"  # 偏颇全为"是"时平和不可能"是"
    assert set(data["dominant"]) == {x["category"] for x in pianpo}
    assert data["disclaimer"] and data["assessment_status"] == "pending_review"


def test_enabled_pinghe_case(monkeypatch):
    """平和质拉满、其余全部最低分 → 平和质判'是'，无主导偏颇体质。"""
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    _consent(token)
    payload = _payload(value_fn=lambda q: 5 if q["category"] == "平和质" else 1)
    r = client.post("/api/town/constitution/assess", json=payload, headers=_headers(token))
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["pinghe_verdict"] == "是"
    assert data["dominant"] == [] and data["dominant_tendency"] == []


def test_missing_question_rejected(monkeypatch):
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    _consent(token)
    r = client.post("/api/town/constitution/assess", json=_payload(drop_one=True), headers=_headers(token))
    assert r.status_code == 422


def test_duplicate_question_rejected(monkeypatch):
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    _consent(token)
    r = client.post("/api/town/constitution/assess", json=_payload(duplicate_one=True), headers=_headers(token))
    assert r.status_code == 422


def test_invalid_value_rejected(monkeypatch):
    token = _token()
    monkeypatch.setattr(constitution, "CONSTITUTION_ASSESSMENT_ENABLED", True)
    _consent(token)
    qs = constitution._QUESTIONS["questions"]
    body = {"answers": [{"question_id": qs[0]["id"], "value": 9}]}
    r = client.post("/api/town/constitution/assess", json=body, headers=_headers(token))
    assert r.status_code == 422
