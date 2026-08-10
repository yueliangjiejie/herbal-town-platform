"""运行监控服务：采集服务健康、票据事件统计、错误率指标。"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Consultation,
    ReviewTask,
    TownEntryTicket,
    TownEntryTicketEvent,
    TownCityAsset,
    TownFoodMemory,
    User,
)


def collect_health_metrics(db: Session) -> dict[str, Any]:
    """采集运行时健康指标，供 /api/monitor/health 使用。"""
    now = datetime.utcnow()
    last_24h = now - timedelta(hours=24)
    last_1h = now - timedelta(hours=1)

    # ── 服务健康 ──────────────────────────────────────
    db_ok = True
    try:
        db.execute(select(func.count()).select_from(User))
    except Exception:
        db_ok = False

    # ── 票据事件统计 (24h) ────────────────────────────
    ticket_events = db.execute(
        select(TownEntryTicketEvent.event_type, func.count())
        .where(TownEntryTicketEvent.created_at >= last_24h)
        .group_by(TownEntryTicketEvent.event_type)
    ).all()
    ticket_stats = {event_type: count for event_type, count in ticket_events}

    # ── 问诊统计 (24h) ────────────────────────────────
    consultations_24h = db.scalar(
        select(func.count()).select_from(Consultation).where(Consultation.created_at >= last_24h)
    ) or 0
    critical_count = db.scalar(
        select(func.count()).select_from(Consultation).where(
            Consultation.created_at >= last_24h, Consultation.safety_level == "critical"
        )
    ) or 0

    # ── 待审核任务 ────────────────────────────────────
    pending_reviews = db.scalar(
        select(func.count()).select_from(ReviewTask).where(ReviewTask.status == 0)
    ) or 0
    pending_assets = db.scalar(
        select(func.count()).select_from(TownCityAsset).where(TownCityAsset.asset_status == 1)
    ) or 0
    pending_food = db.scalar(
        select(func.count()).select_from(TownFoodMemory).where(TownFoodMemory.status == 1)
    ) or 0

    # ── 用户统计 ──────────────────────────────────────
    total_users = db.scalar(select(func.count()).select_from(User)) or 0
    active_users = db.scalar(select(func.count()).select_from(User).where(User.status == 1)) or 0

    # ── Ollama 状态 (轻量探测, 不阻塞) ────────────────
    ollama_status = "unknown"
    try:
        import urllib.request
        req = urllib.request.Request("http://127.0.0.1:11434/api/tags", method="GET")
        with urllib.request.urlopen(req, timeout=2) as resp:
            ollama_status = "ok"
    except Exception:
        ollama_status = "unavailable"

    # ── 综合状态 ──────────────────────────────────────
    overall = "healthy"
    if not db_ok:
        overall = "critical"
    elif ollama_status == "unavailable" or critical_count > 0:
        overall = "degraded"

    return {
        "status": overall,
        "timestamp": now.isoformat(),
        "services": {
            "database": "ok" if db_ok else "error",
            "ollama": ollama_status,
        },
        "tickets_24h": {
            "issued": ticket_stats.get("issued", 0),
            "consumed": ticket_stats.get("consumed", 0),
            "replayed": ticket_stats.get("replayed", 0),
            "expired": ticket_stats.get("expired", 0),
            "invalid": ticket_stats.get("invalid", 0),
        },
        "consultations_24h": {
            "total": consultations_24h,
            "critical": critical_count,
        },
        "pending": {
            "reviews": pending_reviews,
            "city_assets": pending_assets,
            "food_memories": pending_food,
        },
        "users": {
            "total": total_users,
            "active": active_users,
        },
        "alerts": _generate_alerts(db_ok, ollama_status, critical_count, pending_reviews),
    }


def _generate_alerts(db_ok: bool, ollama_status: str, critical_count: int, pending_reviews: int) -> list[dict[str, str]]:
    alerts: list[dict[str, str]] = []
    if not db_ok:
        alerts.append({"level": "critical", "message": "数据库连接异常"})
    if ollama_status == "unavailable":
        alerts.append({"level": "warning", "message": "Ollama 不可用，NPC 对话降级为知识库回退"})
    if critical_count > 0:
        alerts.append({"level": "warning", "message": f"过去24小时有 {critical_count} 例急症分流"})
    if pending_reviews > 20:
        alerts.append({"level": "info", "message": f"待审核任务积压: {pending_reviews} 条"})
    return alerts
