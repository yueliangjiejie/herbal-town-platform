"""Compile the five town learning-card candidates with versioned human reviews."""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "clinic" / "backend" / "app" / "data"
CANDIDATES = DATA_DIR / "town_builtin_knowledge_candidates.json"
REVIEWS = DATA_DIR / "town_builtin_knowledge_reviews.json"
SOURCES = ROOT / "knowledge" / "manifests" / "sources.json"
OUTPUT = DATA_DIR / "town_builtin_knowledge_cards.json"
REVIEW_FIELDS = {
    "review_status", "reviewed_by", "reviewed_at", "review_version", "review_comment", "review_basis",
}


def candidate_sha256(card: dict) -> str:
    content = {key: value for key, value in card.items() if key not in REVIEW_FIELDS}
    canonical = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _valid_timestamp(value: object) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def compile_cards(candidates_payload: dict, reviews_payload: dict, sources_payload: dict) -> dict:
    candidates = candidates_payload.get("cards")
    if not isinstance(candidates, list) or not candidates:
        raise ValueError("内置知识卡候选文件缺少 cards 列表")
    source_records = sources_payload.get("records", [])
    sources = {item.get("source_id"): item for item in source_records}
    if len(sources) != len(source_records) or None in sources:
        raise ValueError("来源清单存在缺失或重复 source_id")
    candidate_by_id = {}
    for card in candidates:
        card_id = card.get("id")
        if not card_id or card_id in candidate_by_id:
            raise ValueError(f"内置知识卡候选 ID 缺失或重复：{card_id or 'unknown'}")
        if not all(card.get(key) for key in ("title", "summary", "source")):
            raise ValueError(f"内置知识卡缺少标题、摘要或来源：{card_id}")
        if not isinstance(card.get("version"), int) or card["version"] < 1:
            raise ValueError(f"内置知识卡版本无效：{card_id}")
        source_ids = card.get("source_ids")
        evidence_refs = card.get("evidence_refs")
        if not isinstance(source_ids, list) or not source_ids or not isinstance(evidence_refs, list) or not evidence_refs:
            raise ValueError(f"内置知识卡缺少来源 ID 或主张级证据：{card_id}")
        if any(source_id not in sources for source_id in source_ids):
            raise ValueError(f"内置知识卡引用了来源清单中不存在的 ID：{card_id}")
        for source_id in source_ids:
            source = sources[source_id]
            if not source.get("title") or not source.get("version") or not (source.get("source_url") or source.get("path")):
                raise ValueError(f"来源清单字段不完整：{source_id}")
        claim_ids = set()
        for ref in evidence_refs:
            if not isinstance(ref, dict):
                raise ValueError(f"主张证据格式无效：{card_id}")
            claim_id = ref.get("claim_id")
            source_id = ref.get("source_id")
            if not claim_id or claim_id in claim_ids or source_id not in source_ids or not ref.get("source_location"):
                raise ValueError(f"主张证据字段缺失、重复或未关联来源：{card_id}")
            source = sources[source_id]
            reference_url = ref.get("source_url") or source.get("source_url")
            if reference_url:
                parsed = urlparse(reference_url)
                if parsed.scheme != "https" or not parsed.hostname:
                    raise ValueError(f"主张证据链接无效：{card_id}/{claim_id}")
                source_url = source.get("source_url")
                if source_url and parsed.hostname != urlparse(source_url).hostname:
                    raise ValueError(f"主张证据链接域名与来源清单不一致：{card_id}/{claim_id}")
            claim_ids.add(claim_id)
        candidate_by_id[card_id] = card

    reviews = reviews_payload.get("reviews")
    if not isinstance(reviews, list):
        raise ValueError("内置知识卡审核快照缺少 reviews 列表")
    histories: dict[str, list[dict]] = {card_id: [] for card_id in candidate_by_id}
    seen_versions = set()
    for review in reviews:
        card_id = review.get("knowledge_id")
        if card_id not in candidate_by_id:
            raise ValueError(f"审核快照引用了未知内置卡片：{card_id or 'unknown'}")
        review_version = review.get("review_version")
        if not isinstance(review_version, int) or review_version < 1 or (card_id, review_version) in seen_versions:
            raise ValueError(f"审核记录版本缺失或重复：{card_id}")
        seen_versions.add((card_id, review_version))
        histories[card_id].append(review)

    compiled = []
    approved_count = 0
    pending_count = 0
    rejected_count = 0
    hashes = {}
    for card_id, candidate in candidate_by_id.items():
        history = sorted(histories[card_id], key=lambda item: item["review_version"])
        if history and [item["review_version"] for item in history] != list(range(1, len(history) + 1)):
            raise ValueError(f"审核记录版本不连续：{card_id}")
        review = history[-1] if history else None
        card = dict(candidate)
        card_hash = candidate_sha256(candidate)
        hashes[card_id] = card_hash
        decision = review.get("decision", "in_review") if review else "in_review"
        if decision not in {"in_review", "approved", "rejected"}:
            raise ValueError(f"审核结论无效：{card_id}")
        if review and review.get("candidate_version") != candidate["version"]:
            raise ValueError(f"审核结论对应的卡片版本已过期：{card_id}")
        if decision in {"approved", "rejected"}:
            if review.get("reviewer_role") not in {"doctor", "admin"}:
                raise ValueError(f"只有医师或管理员可以签核内置卡片：{card_id}")
            if not review.get("reviewed_by") or not _valid_timestamp(review.get("reviewed_at")) or not review.get("review_comment", "").strip():
                raise ValueError(f"已处理的审核记录缺少审核人、时间或意见：{card_id}")
        if decision == "approved":
            required_claims = {ref["claim_id"] for ref in candidate["evidence_refs"]}
            confirmed_claims = set(review.get("confirmed_claim_ids", []))
            if candidate.get("evidence_complete") is not True or confirmed_claims != required_claims:
                raise ValueError(f"批准前必须补齐证据并逐条确认全部主张：{card_id}")
            if review.get("candidate_sha256") != card_hash:
                raise ValueError(f"签核记录与当前卡片内容不一致，必须重新审核：{card_id}")
            card["review_status"] = "approved"
            card["reviewed_by"] = review["reviewed_by"].strip()
            card["reviewer_role"] = review["reviewer_role"]
            card["reviewed_at"] = review["reviewed_at"]
            card["review_version"] = review["review_version"]
            card["review_basis"] = "human_evidence_review"
            approved_count += 1
        else:
            card["review_status"] = "rejected" if decision == "rejected" else "pending_review"
            card["reviewed_by"] = review.get("reviewed_by") if review else None
            card["reviewer_role"] = review.get("reviewer_role") if review else None
            card["reviewed_at"] = review.get("reviewed_at") if review else None
            card["review_version"] = review["review_version"] if review else 0
            card["review_basis"] = None
            pending_count += decision == "in_review"
            rejected_count += decision == "rejected"
        card.pop("review_comment", None)
        compiled.append(card)

    return {
        "schema_version": "1.0",
        "source_candidates": str(CANDIDATES.relative_to(ROOT)),
        "source_reviews": str(REVIEWS.relative_to(ROOT)),
        "status": "approved_subset" if approved_count else "awaiting_human_review",
        "approved_count": approved_count,
        "pending_count": pending_count,
        "rejected_count": rejected_count,
        "candidate_hashes": hashes,
        "cards": compiled,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    payload = compile_cards(
        json.loads(CANDIDATES.read_text(encoding="utf-8")),
        json.loads(REVIEWS.read_text(encoding="utf-8")),
        json.loads(SOURCES.read_text(encoding="utf-8")),
    )
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "approved_count": payload["approved_count"],
        "pending_count": payload["pending_count"],
        "rejected_count": payload["rejected_count"],
        "candidate_hashes": payload["candidate_hashes"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
