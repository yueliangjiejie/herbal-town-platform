"""管理员与医师审核五张小镇内置知识卡。"""

from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_roles
from app.models import TownBuiltinKnowledgeReview, User
from app.schemas import TownBuiltinKnowledgeReviewUpdate, ok
from app.services.town_builtin_knowledge import (
    candidate_sha256,
    current_candidates,
    evidence_gaps,
    update_evidence_refs,
)

router = APIRouter(prefix="/api/town-builtin-reviews", tags=["小镇内置知识卡审核"])


def _payload(card: dict, row: TownBuiltinKnowledgeReview | None, sources: dict[str, dict]) -> dict:
    claim_ids = {ref["claim_id"] for ref in card.get("evidence_refs", [])}
    confirmed = set(json.loads(row.confirmed_claim_ids)) if row else set()
    return {
        "card": card,
        "candidate_version": card["version"],
        "candidate_sha256": candidate_sha256(card),
        "evidence_gaps": evidence_gaps(card, sources),
        "sources": {
            source_id: {
                "title": source.get("title"),
                "author": source.get("author"),
                "version": source.get("version"),
                "source_url": source.get("source_url"),
                "path": source.get("path"),
            }
            for source_id in {ref.get("source_id") for ref in card.get("evidence_refs", [])}
            if (source := sources.get(source_id))
        },
        "confirmed_claim_ids": sorted(confirmed & claim_ids),
        "review": {
            "decision": row.decision if row else "in_review",
            "review_version": row.review_version if row else 0,
            "reviewed_by": row.reviewed_by if row else None,
            "reviewer_role": row.reviewer_role if row else None,
            "reviewed_at": row.reviewed_at.isoformat() + "Z" if row else None,
            "review_comment": row.review_comment if row else "",
        },
    }


@router.get("")
def list_builtin_knowledge_reviews(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor")),
):
    candidates, sources, latest = current_candidates(db)
    items = [_payload(card, latest.get(card_id), sources) for card_id, card in candidates.items()]
    return ok({"items": items, "total": len(items), "notice": "审核记录只在签核后进入小镇运行时；静态页面需下一次正式构建发布。"})


@router.get("/export/snapshot")
def export_builtin_knowledge_review_snapshot(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor")),
):
    rows = db.scalars(select(TownBuiltinKnowledgeReview).order_by(
        TownBuiltinKnowledgeReview.knowledge_id,
        TownBuiltinKnowledgeReview.review_version,
    )).all()
    return ok({
        "schema_version": "1.0",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "total_reviews": len(rows),
        "reviews": [{
            "knowledge_id": row.knowledge_id,
            "review_version": row.review_version,
            "candidate_version": row.candidate_version,
            "decision": row.decision,
            "candidate_sha256": row.candidate_sha256,
            "confirmed_claim_ids": json.loads(row.confirmed_claim_ids),
            "candidate": json.loads(row.candidate_snapshot),
            "reviewed_by": row.reviewed_by,
            "reviewer_role": row.reviewer_role,
            "reviewed_at": row.reviewed_at.isoformat() + "Z",
            "review_comment": row.review_comment,
        } for row in rows],
    })


@router.put("/{knowledge_id}")
def save_builtin_knowledge_review(
    knowledge_id: str,
    body: TownBuiltinKnowledgeReviewUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "doctor")),
):
    candidates, sources, latest = current_candidates(db)
    current = candidates.get(knowledge_id)
    if not current:
        raise HTTPException(404, "内置知识卡候选不存在")
    previous = latest.get(knowledge_id)
    previous_review_version = previous.review_version if previous else 0
    if body.expected_review_version != previous_review_version:
        raise HTTPException(409, "审核记录已被其他人更新，请刷新后再审核")
    if body.candidate_version != current["version"] or body.candidate_sha256 != candidate_sha256(current):
        raise HTTPException(409, "候选内容已变化，请刷新审核页面并重新核对")

    updated = update_evidence_refs(current, body.evidence_refs)
    gaps = evidence_gaps(updated, sources)
    updated["evidence_complete"] = not gaps
    content_changed = updated["evidence_refs"] != current.get("evidence_refs") or updated["evidence_complete"] != current.get("evidence_complete")
    updated["version"] = current["version"] + 1 if content_changed else current["version"]
    claim_ids = {ref["claim_id"] for ref in updated["evidence_refs"]}
    confirmed = set(body.confirmed_claim_ids)
    if not confirmed.issubset(claim_ids):
        raise HTTPException(422, "确认列表包含当前候选中不存在的主张")
    if body.decision == "approved":
        if gaps:
            raise HTTPException(422, "证据尚未补齐：" + "；".join(gaps))
        if confirmed != claim_ids:
            raise HTTPException(422, "批准前必须逐条勾选并确认全部主张")

    review_version = previous_review_version + 1
    reviewed_at = datetime.now(timezone.utc).replace(tzinfo=None)
    row = TownBuiltinKnowledgeReview(
        knowledge_id=knowledge_id,
        review_version=review_version,
        candidate_version=updated["version"],
        decision=body.decision,
        candidate_sha256=candidate_sha256(updated),
        confirmed_claim_ids=json.dumps(sorted(confirmed), ensure_ascii=False),
        candidate_snapshot=json.dumps(updated, ensure_ascii=False, sort_keys=True),
        review_comment=body.review_comment.strip(),
        reviewer_id=user.id,
        reviewed_by=user.username,
        reviewer_role=user.role,
        reviewed_at=reviewed_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return ok(_payload(updated, row, sources), "已保存版本化审核记录")
