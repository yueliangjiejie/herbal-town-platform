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
    town_frontend_url: str = "http://127.0.0.1:5173"
    clinic_frontend_url: str = "http://127.0.0.1:3000"
    town_ticket_ttl_seconds: int = 300
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

settings = Settings()
