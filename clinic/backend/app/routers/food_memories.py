"""本草小镇用户药膳记录：先记录，再审核，最后进入公开小镇内容。"""

from __future__ import annotations

from datetime import datetime
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_roles
from app.models import TownFoodMemory, User
from app.schemas import TownFoodMemoryCreate, TownFoodMemoryReviewDecision, ok
from app.services.food_memory_review import pre_review_food_memory

router = APIRouter(prefix="/api/town/food-memories", tags=["本草小镇药膳记录"])

STATUS_LABELS = {0: "草稿", 1: "待审核", 2: "已发布", 3: "已驳回", 4: "已归档"}
FORBIDDEN_CLAIM_TERMS = ("治疗", "根治", "抗癌", "降糖", "降血压", "减肥保证", "壮阳", "抗病毒", "替代药物")
SAFETY_NOTICE = "药膳记录用于分享饮食与地方文化，不构成诊断、处方或治疗建议。过敏、孕期、儿童及慢病人群请先咨询专业人员。"


def _json_list(value: str) -> list[str]:
    try:
        parsed = json.loads(value or "[]")
    except json.JSONDecodeError:
        return []
    return [str(item) for item in parsed if str(item).strip()]


def _validate_copy(body: TownFoodMemoryCreate) -> None:
    text = " ".join((body.title, body.story, body.steps, body.source_note, *body.ingredients))
    hit = next((term for term in FORBIDDEN_CLAIM_TERMS if term in text), None)
    if hit:
        raise HTTPException(422, f"药膳记录不能包含疾病治疗或功效保证表述：{hit}")
    if body.photo_paths and not body.share_consent:
        raise HTTPException(422, "公开含图片的药膳记录前，请确认你拥有图片使用权并同意公开分享")
    if any(not path.startswith("/uploads/") for path in body.photo_paths):
        raise HTTPException(422, "图片必须先通过平台上传接口保存")


def _clean_list(values: list[str], limit: int) -> list[str]:
    result: list[str] = []
    for item in values:
        value = item.strip()
        if value and value not in result:
            result.append(value[:120])
        if len(result) >= limit:
            break
    return result


def _review_input(item: TownFoodMemory):
    return type("FoodMemoryReviewInput", (), {
        "province": item.province,
        "hometown": item.hometown,
        "title": item.title,
        "story": item.story,
        "ingredients": _json_list(item.ingredients_json),
        "steps": item.steps,
        "source_note": item.source_note,
        "share_consent": bool(item.share_consent),
    })()


def _payload(item: TownFoodMemory, include_owner: bool = False) -> dict:
    result = {
        "id": item.id,
        "hometown": item.hometown,
        "province": item.province,
        "title": item.title,
        "story": item.story,
        "ingredients": _json_list(item.ingredients_json),
        "steps": item.steps,
        "season_term": item.season_term,
        "photo_paths": _json_list(item.photo_paths_json),
        "source_note": item.source_note,
        "status": item.status,
        "status_label": STATUS_LABELS.get(item.status, "未知"),
        "review_comment": item.review_comment,
        "submitted_at": item.submitted_at.isoformat() if item.submitted_at else None,
        "published_at": item.published_at.isoformat() if item.published_at else None,
        "created_at": item.created_at.isoformat(),
        "safety_notice": SAFETY_NOTICE,
        "agent_review": pre_review_food_memory(_review_input(item)),
    }
    if include_owner:
        result["user_id"] = item.user_id
        result["share_consent"] = bool(item.share_consent)
    return result


def _is_manager(user: User) -> bool:
    return user.role in {"admin", "doctor", "operator"}


@router.get("/published")
def published_food_memories(
    hometown: str = Query("", max_length=64),
    province: str = Query("", max_length=64),
    limit: int = Query(24, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = select(TownFoodMemory).where(TownFoodMemory.status == 2).order_by(TownFoodMemory.published_at.desc(), TownFoodMemory.id.desc())
    if hometown.strip():
        query = query.where(TownFoodMemory.hometown.contains(hometown.strip()))
    if province.strip():
        query = query.where(TownFoodMemory.province == province.strip())
    items = db.scalars(query.limit(limit)).all()
    province_rows = db.execute(
        select(TownFoodMemory.province, func.count(TownFoodMemory.id))
        .where(TownFoodMemory.status == 2)
        .group_by(TownFoodMemory.province)
        .order_by(TownFoodMemory.province)
    ).all()
    provinces = [{"name": name or "未标注地区", "count": count} for name, count in province_rows]
    return ok({"items": [_payload(item) for item in items], "total": len(items), "provinces": provinces, "notice": SAFETY_NOTICE})


@router.get("")
def list_food_memories(
    status: Optional[int] = Query(None, ge=0, le=4),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = select(TownFoodMemory).order_by(TownFoodMemory.updated_at.desc(), TownFoodMemory.id.desc())
    if not _is_manager(user):
        query = query.where(TownFoodMemory.user_id == user.id)
    if status is not None:
        query = query.where(TownFoodMemory.status == status)
    items = db.scalars(query.limit(100)).all()
    return ok({"items": [_payload(item, include_owner=True) for item in items], "status_labels": STATUS_LABELS})


@router.post("")
def create_food_memory(body: TownFoodMemoryCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _validate_copy(body)
    item = TownFoodMemory(
        user_id=user.id,
        hometown=body.hometown.strip(),
        province=body.province.strip(),
        title=body.title.strip(),
        story=body.story.strip(),
        ingredients_json=json.dumps(_clean_list(body.ingredients, 20), ensure_ascii=False),
        steps=body.steps.strip(),
        season_term=body.season_term.strip(),
        photo_paths_json=json.dumps(_clean_list(body.photo_paths, 3), ensure_ascii=False),
        source_note=body.source_note.strip(),
        share_consent=1 if body.share_consent else 0,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ok(_payload(item, include_owner=True), msg="药膳记录已保存为草稿")


@router.get("/{memory_id}")
def get_food_memory(memory_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(TownFoodMemory, memory_id)
    if not item:
        raise HTTPException(404, "药膳记录不存在")
    if item.status != 2 and item.user_id != user.id and not _is_manager(user):
        raise HTTPException(403, "无权查看该药膳记录")
    return ok(_payload(item, include_owner=item.user_id == user.id or _is_manager(user)))


@router.put("/{memory_id}")
def update_food_memory(memory_id: int, body: TownFoodMemoryCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(TownFoodMemory, memory_id)
    if not item:
        raise HTTPException(404, "药膳记录不存在")
    if item.user_id != user.id or item.status not in {0, 3}:
        raise HTTPException(403, "仅能编辑自己的草稿或被驳回记录")
    _validate_copy(body)
    item.hometown = body.hometown.strip()
    item.province = body.province.strip()
    item.title = body.title.strip()
    item.story = body.story.strip()
    item.ingredients_json = json.dumps(_clean_list(body.ingredients, 20), ensure_ascii=False)
    item.steps = body.steps.strip()
    item.season_term = body.season_term.strip()
    item.photo_paths_json = json.dumps(_clean_list(body.photo_paths, 3), ensure_ascii=False)
    item.source_note = body.source_note.strip()
    item.share_consent = 1 if body.share_consent else 0
    item.review_comment = ""
    db.commit()
    db.refresh(item)
    return ok(_payload(item, include_owner=True), msg="药膳记录草稿已更新")


@router.post("/{memory_id}/submit")
def submit_food_memory(memory_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(TownFoodMemory, memory_id)
    if not item or item.user_id != user.id:
        raise HTTPException(404, "药膳记录不存在")
    if item.status not in {0, 3}:
        raise HTTPException(409, "当前状态不能重复提交")
    if not item.share_consent:
        raise HTTPException(422, "提交公开审核前，请确认内容与图片可以公开分享")
    item.status = 1
    item.submitted_at = datetime.utcnow()
    item.review_comment = ""
    db.commit()
    db.refresh(item)
    return ok(_payload(item, include_owner=True), msg="已提交运营审核")


@router.post("/{memory_id}/review")
def review_food_memory(
    memory_id: int,
    body: TownFoodMemoryReviewDecision,
    db: Session = Depends(get_db),
    reviewer: User = Depends(require_roles("admin", "doctor", "operator")),
):
    item = db.get(TownFoodMemory, memory_id)
    if not item:
        raise HTTPException(404, "药膳记录不存在")
    if item.status != 1:
        raise HTTPException(409, "只有待审核记录可以审核")
    agent_review = pre_review_food_memory(_review_input(item))
    if body.decision == "approve" and agent_review["blockers"]:
        raise HTTPException(422, "规则预审存在发布阻断项，请先驳回并由投稿人修改")
    item.reviewer_id = reviewer.id
    item.review_comment = body.comment.strip()
    item.reviewed_at = datetime.utcnow()
    if body.decision == "approve":
        item.status = 2
        item.published_at = datetime.utcnow()
    else:
        item.status = 3
        item.published_at = None
    db.commit()
    db.refresh(item)
    return ok(_payload(item, include_owner=True), msg="药膳记录已发布" if body.decision == "approve" else "药膳记录已驳回")
