import os

os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import delete

from app.core.database import SessionLocal
from app.main import app
from app.models import FoodMedicinalReview


client = TestClient(app)


@pytest.fixture(autouse=True)
def clear_food_medicinal_reviews():
    with SessionLocal() as db:
        db.execute(delete(FoodMedicinalReview))
        db.commit()


def complete_review_payload() -> dict:
    return {
        "decision": "approved",
        "official_title": "八角茴香",
        "official_entry_id": 17,
        "official_url": "https://ydz.chp.org.cn/#/item?bookId=1&entryId=17",
        "pharmacopoeia_version": "中华人民共和国药典 2020 年版·一部",
        "origin": "依官方词条复核的植物基原",
        "medicinal_part": "干燥成熟果实",
        "material_form": "完整或破碎的干燥成熟果实",
        "food_scope_confirmation": "依食药物质目录范围使用",
        "review_comment": "已逐项核对正名、基原、部位和形态",
    }


def token(username: str) -> str:
    response = client.post("/api/auth/login", json={"username": username, "password": "123456"})
    assert response.status_code == 200
    return response.json()["data"]["token"]


def headers(username: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token(username)}"}


def test_food_medicinal_review_station_lists_all_106_records():
    response = client.get("/api/food-medicinal-reviews?page=1&page_size=106", headers=headers("operator"))
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total"] == 106
    assert len(data["items"]) == 106
    assert sum(item["automated_match_status"] == "needs_human_review" for item in data["items"]) == 21
    assert sum(item["automated_match_status"] == "exact_match" for item in data["items"]) == 85
    assert all(item["human_review"]["decision"] == "in_review" for item in data["items"])
    assert all("candidate_matches" in item and "human_review" in item for item in data["items"])


def test_operator_can_save_but_cannot_approve_food_medicinal_review():
    item_id = "food-medicinal-materials-106:2002:01"
    payload = {
        "decision": "in_review",
        "official_title": "丁香",
        "official_entry_id": 3,
        "official_url": "https://ydz.chp.org.cn/#/item?bookId=1&entryId=3",
        "pharmacopoeia_version": "中华人民共和国药典 2020 年版·一部",
        "origin": "待由审核人依据官方条目填写",
        "medicinal_part": "待由审核人依据官方条目填写",
        "material_form": "待由审核人依据官方条目填写",
        "food_scope_confirmation": "待由审核人依据目录填写",
        "review_comment": "保存为审核草稿",
    }
    saved = client.put(f"/api/food-medicinal-reviews/{item_id}", json=payload, headers=headers("operator"))
    assert saved.status_code == 200
    assert saved.json()["data"]["decision"] == "in_review"
    payload["decision"] = "approved"
    rejected = client.put(f"/api/food-medicinal-reviews/{item_id}", json=payload, headers=headers("operator"))
    assert rejected.status_code == 403


def test_admin_approval_requires_complete_evidence_fields():
    item_id = "food-medicinal-materials-106:2002:02"
    incomplete = client.put(
        f"/api/food-medicinal-reviews/{item_id}",
        json={"decision": "approved", "review_comment": "不完整资料"},
        headers=headers("admin"),
    )
    assert incomplete.status_code == 422
    assert "基原" in incomplete.json()["msg"]

    invalid_source = client.put(
        "/api/food-medicinal-reviews/food-medicinal-materials-106:2002:03",
        json={**complete_review_payload(), "official_url": "https://example.com/not-official"},
        headers=headers("admin"),
    )
    assert invalid_source.status_code == 422
    assert "ydz.chp.org.cn" in invalid_source.json()["msg"]


def test_admin_can_approve_and_export_a_complete_human_review():
    item_id = "food-medicinal-materials-106:2002:03"
    payload = complete_review_payload()
    saved = client.put(f"/api/food-medicinal-reviews/{item_id}", json=payload, headers=headers("admin"))
    assert saved.status_code == 200
    exported = client.get("/api/food-medicinal-reviews/export/snapshot", headers=headers("admin"))
    assert exported.status_code == 200
    snapshot = exported.json()["data"]
    review = next(item for item in snapshot["reviews"] if item["catalog_item_id"] == item_id)
    assert review["reviewed_by"] == "admin"
    assert review["reviewer_role"] == "admin"
    assert review["reviewed_at"]
    assert len(snapshot["reviews"]) == 106
    assert snapshot["decision_counts"] == {"approved": 1, "in_review": 105, "rejected": 0}
    legacy = client.get("/api/food-medicinal-reviews/export/approved", headers=headers("admin"))
    assert legacy.status_code == 200
    assert len(legacy.json()["data"]["reviews"]) == 1


def test_rejected_food_medicinal_decisions_are_preserved_in_snapshot():
    item_id = "food-medicinal-materials-106:2002:04"
    rejected = client.put(
        f"/api/food-medicinal-reviews/{item_id}",
        json={"decision": "rejected", "review_comment": "待补官方来源"},
        headers=headers("operator"),
    )
    assert rejected.status_code == 200
    exported = client.get("/api/food-medicinal-reviews/export/snapshot", headers=headers("admin"))
    snapshot = exported.json()["data"]
    item = next(row for row in snapshot["reviews"] if row["catalog_item_id"] == item_id)
    assert item["decision"] == "rejected"
    assert snapshot["decision_counts"] == {"approved": 0, "in_review": 105, "rejected": 1}
