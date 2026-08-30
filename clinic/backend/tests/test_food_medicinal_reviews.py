import os

os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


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
    assert sum(item["review_status"] == "pending_review" for item in data["items"]) == 21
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
