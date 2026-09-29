"""106 条食药物质目录的人工证据审核台。"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_roles
from app.models import FoodMedicinalReview, User
from app.schemas import FoodMedicinalReviewUpdate, ok
from app.services.food_medicinal_catalog import sync_food_medicinal_catalog

router = APIRouter(prefix="/api/food-medicinal-reviews", tags=["食药物质审核"])
VERIFICATION_PATH = Path(__file__).resolve().parents[4] / "knowledge" / "catalog" / "food_medicinal_materials_106_verification.json"


def _load_json(path: Path, fallback: dict) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, TypeError, ValueError):
        return fallback


def _records() -> list[dict]:
    verification = _load_json(VERIFICATION_PATH, {"records": []})
    return [record for record in verification.get("records", []) if record.get("catalog_item_id")]


def _is_publishable_review(row: FoodMedicinalReview, reviewer: User | None = None) -> bool:
    required = (
        row.official_title,
        row.official_url,
        row.pharmacopoeia_version,
        row.origin,
        row.medicinal_part,
        row.material_form,
        row.food_scope_confirmation,
        row.review_comment,
        row.reviewer_id,
        row.reviewed_at,
    )
    fields_complete = all(value.strip() if isinstance(value, str) else value for value in required)
    parsed_url = urlparse(row.official_url.strip())
    official_url = parsed_url.scheme == "https" and parsed_url.hostname == "ydz.chp.org.cn"
    return row.decision == "approved" and fields_complete and official_url and reviewer is not None and reviewer.role in {"admin", "doctor"}


def _review_payload(row: FoodMedicinalReview | None) -> dict:
    if not row:
        return {"decision": "in_review"}
    return {
        "id": row.id,
        "decision": row.decision,
        "official_title": row.official_title,
        "official_entry_id": row.official_entry_id,
        "official_url": row.official_url,
        "pharmacopoeia_version": row.pharmacopoeia_version,
        "origin": row.origin,
        "medicinal_part": row.medicinal_part,
        "material_form": row.material_form,
        "food_scope_confirmation": row.food_scope_confirmation,
        "review_comment": row.review_comment,
        "reviewer_id": row.reviewer_id,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
    }


def _record_payload(record: dict, review: FoodMedicinalReview | None) -> dict:
    return {
        "catalog_item_id": record.get("catalog_item_id"),
        "name": record.get("name", ""),
        "batch_label": record.get("batch_label", ""),
        "food_scope": record.get("food_scope", ""),
        "official_database": record.get("official_database", ""),
        "checked_at": record.get("checked_at"),
        "query_names": record.get("query_names", []),
        "candidate_matches": record.get("candidate_matches", []),
        "match_type": record.get("match_type", ""),
        "automated_match_status": record.get("automated_match_status")
        or ("exact_match" if record.get("review_status") == "approved" else "needs_human_review"),
        "review_reason": record.get("review_reason", ""),
        "entry_id": record.get("entry_id"),
        "title": record.get("title", ""),
        "page_num": record.get("page_num"),
        "source_url": record.get("source_url", ""),
        "detail": record.get("detail", {}),
        "human_review": _review_payload(review),
    }


@router.get("")
def list_food_medicinal_reviews(
    keyword: str = "",
    review_status: str = Query("", pattern="^(|approved|pending_review|in_review|rejected)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=106),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor", "operator")),
):
    records = _records()
    saved = {
        row.catalog_item_id: row
        for row in db.scalars(select(FoodMedicinalReview)).all()
    }
    if keyword:
        records = [record for record in records if keyword.lower() in record.get("name", "").lower() or keyword.lower() in " ".join(record.get("query_names", [])).lower()]
    if review_status == "approved":
        records = [record for record in records if saved.get(record["catalog_item_id"]) and saved[record["catalog_item_id"]].decision == "approved"]
    elif review_status in {"pending_review", "in_review"}:
        records = [record for record in records if not saved.get(record["catalog_item_id"]) or saved[record["catalog_item_id"]].decision == "in_review"]
    elif review_status == "rejected":
        records = [record for record in records if saved.get(record["catalog_item_id"]) and saved[record["catalog_item_id"]].decision == "rejected"]
    records.sort(key=lambda record: (record.get("automated_match_status") == "exact_match", record.get("name", "")))
    total = len(records)
    start = (page - 1) * page_size
    items = [_record_payload(record, saved.get(record["catalog_item_id"])) for record in records[start : start + page_size]]
    return ok({"total": total, "items": items, "page": page, "page_size": page_size})


@router.get("/export/snapshot")
def export_food_medicinal_review_snapshot(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor")),
):
    """导出 106 条当前审核状态；导出本身不发布任何内容。"""
    return ok(_food_medicinal_review_snapshot(db, include_all=True))


@router.get("/export/approved")
def export_approved_food_medicinal_reviews(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor")),
):
    """兼容旧调用方：只导出字段完整且由医师/管理员批准的子集。"""
    return ok(_food_medicinal_review_snapshot(db, include_all=False))


def _food_medicinal_review_snapshot(db: Session, include_all: bool) -> dict:
    verification = _load_json(VERIFICATION_PATH, {})
    saved = {row.catalog_item_id: row for row in db.scalars(select(FoodMedicinalReview)).all()}
    reviews = []
    for record in _records():
        row = saved.get(record["catalog_item_id"])
        if row is None:
            if include_all:
                reviews.append({"catalog_item_id": record["catalog_item_id"], "decision": "in_review"})
            continue
        if row.decision not in {"approved", "rejected", "in_review"}:
            raise HTTPException(500, f"存在无效审核状态：{row.catalog_item_id}")
        reviewer = db.get(User, row.reviewer_id) if row.reviewer_id else None
        if row.decision == "approved" and not _is_publishable_review(row, reviewer):
            raise HTTPException(409, f"已批准记录字段不完整或来源无效：{row.catalog_item_id}")
        if not include_all and row.decision != "approved":
            continue
        reviews.append({
            "catalog_item_id": row.catalog_item_id,
            "decision": row.decision,
            "official_title": row.official_title,
            "official_entry_id": row.official_entry_id,
            "official_url": row.official_url,
            "pharmacopoeia_version": row.pharmacopoeia_version,
            "origin": row.origin,
            "medicinal_part": row.medicinal_part,
            "material_form": row.material_form,
            "food_scope_confirmation": row.food_scope_confirmation,
            "review_comment": row.review_comment,
            "reviewed_by": reviewer.username if reviewer else f"user:{row.reviewer_id}",
            "reviewer_role": reviewer.role if reviewer else None,
            "reviewed_at": row.reviewed_at.isoformat(),
        })
    reviews.sort(key=lambda item: item["catalog_item_id"])
    decision_counts = {decision: sum(item["decision"] == decision for item in reviews) for decision in ("approved", "in_review", "rejected")}
    return {
        "schema_version": "1.0",
        "catalog_id": verification.get("catalog_id", "food-medicinal-materials-106"),
        "catalog_version": verification.get("catalog_version", ""),
        "exported_at": datetime.utcnow().isoformat(),
        "approved_count": decision_counts["approved"],
        "decision_counts": decision_counts,
        "reviews": reviews,
    }


@router.get("/{catalog_item_id}")
def get_food_medicinal_review(
    catalog_item_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor", "operator")),
):
    record = next((item for item in _records() if item.get("catalog_item_id") == catalog_item_id), None)
    if not record:
        raise HTTPException(404, "目录条目不存在")
    review = db.scalar(select(FoodMedicinalReview).where(FoodMedicinalReview.catalog_item_id == catalog_item_id))
    return ok(_record_payload(record, review))


@router.put("/{catalog_item_id}")
def update_food_medicinal_review(
    catalog_item_id: str,
    body: FoodMedicinalReviewUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor", "operator")),
):
    record = next((item for item in _records() if item.get("catalog_item_id") == catalog_item_id), None)
    if not record:
        raise HTTPException(404, "目录条目不存在")
    if body.decision == "approved" and user.role not in {"admin", "doctor"}:
        raise HTTPException(403, "知识运营人员只能保存核验草稿，不能批准发布")
    if body.decision == "approved":
        required = {
            "药典正式名称": body.official_title,
            "药典来源链接": body.official_url,
            "药典版本": body.pharmacopoeia_version,
            "基原": body.origin,
            "药用/可食部位": body.medicinal_part,
            "形态边界": body.material_form,
            "食品范围核对": body.food_scope_confirmation,
            "审核意见": body.review_comment,
        }
        missing = [label for label, value in required.items() if not value.strip()]
        if missing:
            raise HTTPException(422, "批准前必须补齐：" + "、".join(missing))
        parsed_url = urlparse(body.official_url.strip())
        if parsed_url.scheme != "https" or parsed_url.hostname != "ydz.chp.org.cn":
            raise HTTPException(422, "药典来源链接必须来自 https://ydz.chp.org.cn/")
    review = db.scalar(select(FoodMedicinalReview).where(FoodMedicinalReview.catalog_item_id == catalog_item_id))
    if review is None:
        review = FoodMedicinalReview(catalog_item_id=catalog_item_id)
        db.add(review)
    for key, value in body.model_dump().items():
        setattr(review, key, value)
    review.reviewer_id = user.id
    review.reviewed_at = datetime.utcnow()
    db.flush()
    sync_food_medicinal_catalog(db)
    db.commit()
    db.refresh(review)
    return ok(_review_payload(review), "审核记录已保存；尚未同步公开知识或 NPC")
