import json
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.database import Base, engine
from app.routers import auth, consultations, diagnostics, food_memories, food_medicinal_reviews, knowledge, mcp, platform, seasonal_challenge, share_cards, town, town_builtin_reviews, town_content, town_learning, town_templates
from app.seed import seed

Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
Base.metadata.create_all(bind=engine)
seed()

app = FastAPI(title=settings.app_name, version="1.0.0", description="中医知识学习与辨证辅助，不替代执业医师诊断。", openapi_url="/api/openapi.json", docs_url="/api/docs")
cors_origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=cors_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for router in (auth.router, consultations.router, diagnostics.router, food_memories.router, food_medicinal_reviews.router, knowledge.router, mcp.router, platform.router, seasonal_challenge.router, share_cards.router, town.router, town_builtin_reviews.router, town_content.router, town_learning.router, town_templates.router): app.include_router(router)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"code": exc.status_code, "msg": str(exc.detail), "data": None})

@app.get("/", include_in_schema=False)
def root():
    """本地开发入口：访问后端根地址时直接进入 Vue 应用。"""
    return RedirectResponse(url="http://127.0.0.1:3000/", status_code=307)

def _check_db() -> dict:
    try:
        from sqlalchemy import text
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"name": "database", "status": "ok"}
    except Exception as exc:
        return {"name": "database", "status": "error", "detail": str(exc)[:200]}

def _check_ollama() -> dict:
    try:
        import urllib.request
        req = urllib.request.Request("http://127.0.0.1:11434/api/tags", method="GET")
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read())
            models = [m.get("name", "") for m in data.get("models", [])]
        return {"name": "ollama", "status": "ok", "models": models, "degraded": False}
    except Exception:
        return {"name": "ollama", "status": "unavailable", "models": [], "degraded": True}

@app.get("/health", include_in_schema=False)
def health():
    checks = [_check_db(), _check_ollama()]
    all_ok = all(c["status"] == "ok" or c.get("degraded") for c in checks)
    return {
        "code": 200,
        "msg": "success",
        "data": {
            "name": settings.app_name,
            "status": "ok" if all_ok else "degraded",
            "environment": settings.environment,
            "safety": "仅用于学习与辨证辅助，不替代执业医师诊断",
            "checks": checks,
        },
    }
