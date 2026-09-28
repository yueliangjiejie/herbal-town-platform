"""Versioned review helpers for the five built-in town study cards."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import TownBuiltinKnowledgeReview, User

ROOT = Path(__file__).resolve().parents[4]
CANDIDATES_PATH = ROOT / "clinic/backend/app/data/town_builtin_knowledge_candidates.json"
SOURCES_PATH = ROOT / "knowledge/manifests/sources.json"
REVIEW_FIELDS = {
    "review_status", "reviewed_by", "reviewed_at", "review_version", "review_comment", "review_basis",
    "reviewer_role", "candidate_sha256", "confirmed_claim_ids",
}


def load_candidates() -> tuple[dict[str, dict], dict[str, dict]]:
    candidate_payload = json.loads(CANDIDATES_PATH.read_text(encoding="utf-8"))
    source_payload = json.loads(SOURCES_PATH.read_text(encoding="utf-8"))
    candidates = {card["id"]: card for card in candidate_payload["cards"]}
    sources = {source["source_id"]: source for source in source_payload["records"]}
    if len(candidates) != len(candidate_payload["cards"]):
        raise RuntimeError("内置知识卡候选 ID 重复")
    return candidates, sources


def candidate_sha256(card: dict) -> str:
    content = {key: value for key, value in card.items() if key not in REVIEW_FIELDS}
    canonical = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def latest_reviews(db: Session) -> dict[str, TownBuiltinKnowledgeReview]:
    latest: dict[str, TownBuiltinKnowledgeReview] = {}
    for row in db.scalars(select(TownBuiltinKnowledgeReview).order_by(TownBuiltinKnowledgeReview.review_version)).all():
        if row.knowledge_id not in latest or latest[row.knowledge_id].review_version < row.review_version:
            latest[row.knowledge_id] = row
    return latest


def current_candidates(db: Session) -> tuple[dict[str, dict], dict[str, dict], dict[str, TownBuiltinKnowledgeReview]]:
    candidates, sources = load_candidates()
    latest = latest_reviews(db)
    for card_id, row in latest.items():
        if card_id not in candidates:
            continue
        snapshot = json.loads(row.candidate_snapshot)
        if snapshot.get("id") != card_id:
            raise RuntimeError(f"内置知识卡审核快照 ID 不一致：{card_id}")
        candidates[card_id] = snapshot
    return candidates, sources, latest


def evidence_gaps(card: dict, sources: dict[str, dict]) -> list[str]:
    gaps = []
    claims = card.get("evidence_refs", [])
    if not claims:
        return ["缺少主张级证据"]
    for ref in claims:
        label = ref.get("claim_id") or "未命名主张"
        source = sources.get(ref.get("source_id"))
        if not source:
            gaps.append(f"{label}：来源 ID 不在来源清单")
            continue
        location = str(ref.get("source_location") or "").strip()
        if not location or any(marker in location for marker in ("需补", "待核对", "待补", "待复核")):
            gaps.append(f"{label}：需补齐来源具体位置")
        source_url = str(ref.get("source_url") or "").strip()
        base_url = str(source.get("source_url") or "").strip()
        if base_url:
            base_host = urlparse(base_url).hostname
            parsed = urlparse(source_url)
            if parsed.scheme != "https" or not parsed.hostname or parsed.hostname != base_host:
                gaps.append(f"{label}：需提供该来源官方 HTTPS 链接")
        elif source.get("path"):
            if source_url:
                gaps.append(f"{label}：项目内部来源不应填写外部链接")
        else:
            gaps.append(f"{label}：来源清单缺少链接或本地路径")
    return gaps


def update_evidence_refs(card: dict, submitted_refs: list[dict]) -> dict:
    current_refs = card.get("evidence_refs", [])
    by_claim = {ref.get("claim_id"): ref for ref in current_refs}
    submitted = {ref.get("claim_id"): ref for ref in submitted_refs if isinstance(ref, dict)}
    if len(submitted) != len(submitted_refs) or set(submitted) != set(by_claim):
        raise HTTPException(422, "证据主张 ID 必须与当前候选逐条一致，不可增删主张")
    updated = dict(card)
    refs = []
    for claim_id, original in by_claim.items():
        incoming = submitted[claim_id]
        if incoming.get("source_id") != original.get("source_id") or incoming.get("claim_scope") != original.get("claim_scope"):
            raise HTTPException(422, f"{claim_id} 的来源 ID 与适用范围不可由审核表单修改")
        ref = dict(original)
        ref["source_url"] = str(incoming.get("source_url") or "").strip()
        ref["source_location"] = str(incoming.get("source_location") or "").strip()
        refs.append(ref)
    updated["evidence_refs"] = refs
    return updated


def approved_builtin_cards(db: Session) -> list[dict]:
    candidates, sources, latest = current_candidates(db)
    approved = []
    for card_id, row in latest.items():
        user = db.get(User, row.reviewer_id)
        card = candidates.get(card_id)
        if (
            not card
            or row.decision != "approved"
            or row.reviewer_role not in {"admin", "doctor"}
            or not user
            or row.candidate_version != card.get("version")
            or row.candidate_sha256 != candidate_sha256(card)
            or not card.get("evidence_complete")
            or evidence_gaps(card, sources)
        ):
            continue
        confirmed = set(json.loads(row.confirmed_claim_ids))
        if confirmed != {ref["claim_id"] for ref in card["evidence_refs"]}:
            continue
        card = dict(card)
        card.update({
            "review_status": "approved",
            "reviewed_by": row.reviewed_by,
            "reviewer_role": row.reviewer_role,
            "reviewed_at": row.reviewed_at.isoformat() + "Z",
            "review_version": row.review_version,
            "review_basis": "human_evidence_review",
            "candidate_sha256": row.candidate_sha256,
        })
        approved.append(card)
    return approved
