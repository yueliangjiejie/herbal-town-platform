"""本草小镇城市模板的运营审核与事实来源核对工作流。"""

from __future__ import annotations

import json
from datetime import datetime
from typing import Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_roles
from app.models import TownCityFact, TownCityTemplate, User
from app.schemas import TownCityFactCreate, TownCityFactDecision, TownCityReviewDecision, TownCityTemplateCreate, ok

router = APIRouter(prefix="/api/town/city-templates", tags=["本草小镇城市模板"])
MANAGER_ROLES = ("admin", "operator", "doctor")
TEMPLATE_STATUS = {0: "draft", 1: "pending", 2: "published", 3: "rejected", 4: "archived"}
FACT_STATUS = {0: "unverified", 1: "verified", 2: "rejected"}


def _list_json(value: str):
    try:
        parsed = json.loads(value or "[]")
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def _landmarks(values: list[str]) -> list[str]:
    result = []
    for item in values:
        value = item.strip()[:24]
        if value and value not in result:
            result.append(value)
        if len(result) >= 5:
            break
    return result


def _fact_payload(fact: TownCityFact):
    return {
        "id": fact.id,
        "fact_type": fact.fact_type,
        "statement": fact.statement,
        "source_url": fact.source_url,
        "source_title": fact.source_title,
        "status": fact.status,
        "status_label": FACT_STATUS.get(fact.status, "unknown"),
        "verification_note": fact.verification_note,
        "verifier_id": fact.verifier_id,
        "verified_at": fact.verified_at.isoformat() if fact.verified_at else None,
    }


def _template_payload(template: TownCityTemplate, facts: list[TownCityFact]):
    return {
        "id": template.id,
        "hometown": template.hometown,
        "province": template.province,
        "style": template.style,
        "summary": template.summary,
        "landmarks": _list_json(template.landmarks_json),
        "status": template.status,
        "status_label": TEMPLATE_STATUS.get(template.status, "unknown"),
        "created_by": template.created_by,
        "reviewer_id": template.reviewer_id,
        "review_comment": template.review_comment,
        "submitted_at": template.submitted_at.isoformat() if template.submitted_at else None,
        "reviewed_at": template.reviewed_at.isoformat() if template.reviewed_at else None,
        "published_at": template.published_at.isoformat() if template.published_at else None,
        "created_at": template.created_at.isoformat(),
        "facts": [_fact_payload(fact) for fact in facts],
        "facts_total": len(facts),
        "facts_verified": sum(fact.status == 1 for fact in facts),
        "facts_pending": sum(fact.status == 0 for fact in facts),
        "facts_rejected": sum(fact.status == 2 for fact in facts),
        "health_data_shared": False,
    }


def _facts(db: Session, template_id: int):
    return db.scalars(select(TownCityFact).where(TownCityFact.template_id == template_id).order_by(TownCityFact.id.asc())).all()


def _template_or_404(db: Session, template_id: int):
    template = db.get(TownCityTemplate, template_id)
    if not template:
        raise HTTPException(404, "城市模板不存在")
    return template


def _can_edit(template: TownCityTemplate, user: User):
    if user.role in MANAGER_ROLES or template.created_by == user.id:
        return
    raise HTTPException(403, "只能编辑自己的城市模板")


@router.get("/published")
def published_templates(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    templates = db.scalars(select(TownCityTemplate).where(TownCityTemplate.status == 2).order_by(TownCityTemplate.published_at.desc())).all()
    return ok({"items": [_template_payload(template, _facts(db, template.id)) for template in templates], "total": len(templates)})


@router.get("")
def list_templates(status: Optional[int] = Query(None, ge=0, le=4), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = select(TownCityTemplate).order_by(TownCityTemplate.id.desc())
    if user.role not in MANAGER_ROLES:
        query = query.where(TownCityTemplate.created_by == user.id)
    if status is not None:
        query = query.where(TownCityTemplate.status == status)
    templates = db.scalars(query).all()
    return ok({"items": [_template_payload(template, _facts(db, template.id)) for template in templates], "total": len(templates)})


@router.post("")
def create_template(body: TownCityTemplateCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    template = TownCityTemplate(hometown=body.hometown.strip(), province=body.province.strip(), style=body.style, summary=body.summary.strip(), landmarks_json=json.dumps(_landmarks(body.landmarks), ensure_ascii=False), created_by=user.id)
    db.add(template)
    db.commit()
    db.refresh(template)
    return ok(_template_payload(template, []), msg="城市模板已保存为草稿")


@router.get("/{template_id}")
def get_template(template_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    template = _template_or_404(db, template_id)
    if user.role not in MANAGER_ROLES and template.created_by != user.id:
        raise HTTPException(403, "无权查看该城市模板")
    return ok(_template_payload(template, _facts(db, template.id)))


@router.post("/{template_id}/facts")
def add_fact(template_id: int, body: TownCityFactCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    template = _template_or_404(db, template_id)
    _can_edit(template, user)
    parsed = urlparse(body.source_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(422, "事实来源必须是 http(s) 链接")
    fact = TownCityFact(template_id=template.id, fact_type=body.fact_type.strip() or "landmark", statement=body.statement.strip(), source_url=body.source_url.strip(), source_title=body.source_title.strip())
    if template.status in {2, 4}:
        raise HTTPException(409, "已发布或已归档模板不能直接追加事实")
    db.add(fact)
    if template.status == 3:
        template.status = 0
    db.commit()
    db.refresh(fact)
    return ok(_fact_payload(fact), msg="事实证据已添加，等待核对")


@router.post("/{template_id}/submit")
def submit_template(template_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    template = _template_or_404(db, template_id)
    _can_edit(template, user)
    if template.status not in {0, 3}:
        raise HTTPException(409, "当前模板状态不能提交")
    template.status = 1
    template.submitted_at = datetime.utcnow()
    template.review_comment = ""
    db.commit()
    return ok({"id": template.id, "status": template.status, "status_label": TEMPLATE_STATUS[template.status]}, msg="城市模板已提交审核")


@router.post("/{template_id}/facts/{fact_id}/review")
def review_fact(template_id: int, fact_id: int, body: TownCityFactDecision, db: Session = Depends(get_db), reviewer: User = Depends(require_roles(*MANAGER_ROLES))):
    template = _template_or_404(db, template_id)
    fact = db.scalar(select(TownCityFact).where(TownCityFact.id == fact_id, TownCityFact.template_id == template.id))
    if not fact:
        raise HTTPException(404, "事实证据不存在")
    fact.status = 1 if body.decision == "verify" else 2
    fact.verifier_id = reviewer.id
    fact.verification_note = body.comment.strip()
    fact.verified_at = datetime.utcnow()
    db.commit()
    return ok(_fact_payload(fact), msg="事实核对结果已保存")


@router.post("/{template_id}/review")
def review_template(template_id: int, body: TownCityReviewDecision, db: Session = Depends(get_db), reviewer: User = Depends(require_roles(*MANAGER_ROLES))):
    template = _template_or_404(db, template_id)
    if template.status != 1:
        raise HTTPException(409, "只有待审核模板可以发布或驳回")
    facts = _facts(db, template.id)
    if body.decision == "approve":
        if not facts or any(fact.status != 1 for fact in facts):
            raise HTTPException(409, "发布前必须完成全部事实证据核对")
        template.status = 2
        template.published_at = datetime.utcnow()
    else:
        template.status = 3
        template.published_at = None
    template.reviewer_id = reviewer.id
    template.review_comment = body.comment.strip()
    template.reviewed_at = datetime.utcnow()
    db.commit()
    return ok(_template_payload(template, facts), msg="城市模板审核结果已保存")
