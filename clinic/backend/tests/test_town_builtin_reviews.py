import os

os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import delete

from app.core.database import SessionLocal
from app.main import app
from app.models import TownBuiltinKnowledgeReview


client = TestClient(app)


@pytest.fixture(autouse=True)
def clear_builtin_reviews():
    with SessionLocal() as db:
        db.execute(delete(TownBuiltinKnowledgeReview))
        db.commit()
    yield
    with SessionLocal() as db:
        db.execute(delete(TownBuiltinKnowledgeReview))
        db.commit()


def headers(username: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"username": username, "password": "123456"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['data']['token']}"}


def test_review_entry_is_authenticated_and_shows_five_cards_and_gaps():
    assert client.get("/api/town-builtin-reviews").status_code == 401
    assert client.get("/api/town-builtin-reviews", headers=headers("operator")).status_code == 403
    response = client.get("/api/town-builtin-reviews", headers=headers("admin"))
    assert response.status_code == 200
    payload = response.json()["data"]
    assert payload["total"] == 5
    assert {item["card"]["id"] for item in payload["items"]} == {
        "herb-gui-zhi", "herb-ginger-processing", "seasonal-autumn", "compatibility-eighteen", "classic-safety",
    }
    gui_zhi = next(item for item in payload["items"] if item["card"]["id"] == "herb-gui-zhi")
    assert gui_zhi["evidence_gaps"]


def test_approval_requires_complete_sources_and_each_claim_confirmed():
    headers_admin = headers("admin")
    response = client.get("/api/town-builtin-reviews", headers=headers_admin).json()["data"]["items"]
    card = next(item for item in response if item["card"]["id"] == "herb-gui-zhi")
    body = {
        "decision": "approved",
        "candidate_version": card["candidate_version"],
        "candidate_sha256": card["candidate_sha256"],
        "evidence_refs": card["card"]["evidence_refs"],
        "confirmed_claim_ids": [ref["claim_id"] for ref in card["card"]["evidence_refs"]],
        "review_comment": "已核验",
        "expected_review_version": 0,
    }
    saved = client.put("/api/town-builtin-reviews/herb-gui-zhi", json=body, headers=headers_admin)
    assert saved.status_code == 422
    assert "证据尚未补齐" in saved.json()["msg"]


def test_verified_builtin_card_enters_public_api_and_npc_runtime():
    headers_admin = headers("admin")
    listed = client.get("/api/town-builtin-reviews", headers=headers_admin).json()["data"]["items"]
    card = next(item for item in listed if item["card"]["id"] == "compatibility-eighteen")
    body = {
        "decision": "approved",
        "candidate_version": card["candidate_version"],
        "candidate_sha256": card["candidate_sha256"],
        "evidence_refs": card["card"]["evidence_refs"],
        "confirmed_claim_ids": [ref["claim_id"] for ref in card["card"]["evidence_refs"]],
        "review_comment": "逐项核对附录来源、主张范围和安全提示",
        "expected_review_version": 0,
    }
    approved = client.put("/api/town-builtin-reviews/compatibility-eighteen", json=body, headers=headers_admin)
    assert approved.status_code == 200
    result = approved.json()["data"]
    assert result["review"]["reviewed_by"] == "admin"
    assert result["review"]["reviewer_role"] == "admin"
    assert result["review"]["review_version"] == 1
    assert result["candidate_version"] == 2

    cards = client.get("/api/town/public/knowledge-cards").json()["data"]["cards"]
    published = next(item for item in cards if item["id"] == "compatibility-eighteen")
    assert published["reviewed_by"] == "admin"
    assert published["review_status"] == "approved"
    assert published["reviewer_role"] == "admin"

    npcs = client.get("/api/town/npcs", headers=headers_admin).json()["data"]
    inspector = next(item for item in npcs if item["id"] == "safety-inspector")
    assert any(item["id"] == "compatibility-eighteen" for item in inspector["knowledge_cards"])

    stale = client.put("/api/town-builtin-reviews/compatibility-eighteen", json=body, headers=headers_admin)
    assert stale.status_code == 409
