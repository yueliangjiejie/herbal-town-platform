from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]

class Settings(BaseSettings):
    app_name: str = "倪海厦经方中医辨证系统"
    database_url: str = f"sqlite:///{BASE_DIR / 'nihaisha_tcm.db'}"
    jwt_secret: str = "dev-only-change-in-production-nihaisha-tcm"
    jwt_expire_minutes: int = 1440
    upload_dir: str = str(BASE_DIR / "uploads")
    max_upload_bytes: int = 10 * 1024 * 1024
    environment: str = "development"
    town_frontend_url: str = "http://127.0.0.1:8099"
    clinic_frontend_url: str = "http://127.0.0.1:3000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:8099,http://127.0.0.1:8099"
    town_ticket_ttl_seconds: int = 300
    convex_url: str = "http://127.0.0.1:3210"
    google_oauth_client_id: str = ""
    model_secret_master_key: str = ""
    model_usage_path: str = str(BASE_DIR / ".runtime/model_usage.sqlite3")
    model_requests_per_minute: int = 30
    npc_daily_token_budget: int = 0
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

settings = Settings()
