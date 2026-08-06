from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.database import Base, engine
from app.routers import auth, consultations, diagnostics, food_memories, knowledge, platform, town, town_templates
from app.seed import seed

Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
Base.metadata.create_all(bind=engine)
seed()

app = FastAPI(title=settings.app_name, version="1.0.0", description="中医知识学习与辨证辅助，不替代执业医师诊断。")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for router in (auth.router, consultations.router, diagnostics.router, food_memories.router, knowledge.router, platform.router, town.router, town_templates.router): app.include_router(router)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"code": exc.status_code, "msg": str(exc.detail), "data": None})

@app.get("/", include_in_schema=False)
def root():
    """本地开发入口：访问后端根地址时直接进入 Vue 应用。"""
    return RedirectResponse(url="http://127.0.0.1:3000/", status_code=307)

@app.get("/health", include_in_schema=False)
def health():
    return {"code": 200, "msg": "success", "data": {"name": settings.app_name, "status": "ok", "safety": "仅用于学习与辨证辅助"}}
