import os
import uuid

os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from google.auth.exceptions import GoogleAuthError

from app.core.config import settings
from app.main import app
from app.routers import auth


client = TestClient(app)


def test_google_login_creates_and_reuses_local_session(monkeypatch):
    subject = "google-test-" + uuid.uuid4().hex
    monkeypatch.setattr(settings, "google_oauth_client_id", "test-client.apps.googleusercontent.com")
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential, client_id: {
        "sub": subject,
        "email": "visitor@example.com",
        "email_verified": True,
        "name": "海外学习者",
        "picture": "https://example.com/avatar.png",
    })

    first = client.post("/api/auth/google", json={"credential": "x" * 100})
    second = client.post("/api/auth/google", json={"credential": "y" * 100})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["data"]["user"]["id"] == second.json()["data"]["user"]["id"]
    assert first.json()["data"]["user"]["role"] == "user"
    assert first.json()["data"]["user"]["username"].startswith("google_")
    assert first.json()["data"]["token"]


def test_verified_configured_google_account_becomes_admin(monkeypatch):
    subject = "google-admin-" + uuid.uuid4().hex
    email = "owner@example.com"
    monkeypatch.setattr(settings, "google_oauth_client_id", "test-client.apps.googleusercontent.com")
    monkeypatch.setattr(settings, "google_admin_email", "")
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential, client_id: {
        "sub": subject,
        "email": email,
        "email_verified": True,
    })

    first = client.post("/api/auth/google", json={"credential": "x" * 100})
    assert first.json()["data"]["user"]["role"] == "user"

    monkeypatch.setattr(settings, "google_admin_email", email.upper())
    promoted = client.post("/api/auth/google", json={"credential": "x" * 100})
    assert promoted.json()["data"]["user"]["id"] == first.json()["data"]["user"]["id"]
    assert promoted.json()["data"]["user"]["role"] == "admin"

    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential, client_id: {
        "sub": "different-" + subject,
        "email": "visitor@example.com",
        "email_verified": True,
    })
    other = client.post("/api/auth/google", json={"credential": "x" * 100})
    assert other.json()["data"]["user"]["role"] == "user"


def test_google_login_rejects_invalid_credential(monkeypatch):
    monkeypatch.setattr(settings, "google_oauth_client_id", "test-client.apps.googleusercontent.com")
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential, client_id: (_ for _ in ()).throw(ValueError("invalid")))

    response = client.post("/api/auth/google", json={"credential": "x" * 100})

    assert response.status_code == 401
    assert response.json()["msg"] == "Google 登录凭证无效"


def test_google_login_reports_temporary_verification_outage(monkeypatch):
    monkeypatch.setattr(settings, "google_oauth_client_id", "test-client.apps.googleusercontent.com")
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential, client_id: (_ for _ in ()).throw(GoogleAuthError("offline")))

    response = client.post("/api/auth/google", json={"credential": "x" * 100})

    assert response.status_code == 503
    assert response.json()["msg"] == "Google 登录服务暂时不可用"
