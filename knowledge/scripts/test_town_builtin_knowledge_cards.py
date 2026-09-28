import copy
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_town_builtin_knowledge_cards import candidate_sha256, compile_cards


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "clinic/backend/app/data"


@pytest.fixture
def inputs():
    return (
        json.loads((DATA / "town_builtin_knowledge_candidates.json").read_text()),
        json.loads((DATA / "town_builtin_knowledge_reviews.json").read_text()),
        json.loads((ROOT / "knowledge/manifests/sources.json").read_text()),
    )


def test_initial_snapshot_keeps_all_five_candidates_pending(inputs):
    compiled = compile_cards(*inputs)
    assert compiled["approved_count"] == 0
    assert compiled["pending_count"] == 5
    assert all(card["review_status"] == "pending_review" for card in compiled["cards"])


def test_approved_card_requires_signed_current_candidate_and_all_claims(inputs):
    candidates, reviews, sources = copy.deepcopy(inputs)
    candidate = candidates["cards"][0]
    candidate["evidence_complete"] = True
    review = reviews["reviews"][0]
    review.update({
        "decision": "approved",
        "candidate_sha256": candidate_sha256(candidate),
        "reviewer_role": "doctor",
        "reviewed_by": "审核医师甲",
        "reviewed_at": "2026-09-28T10:00:00+08:00",
        "review_comment": "逐条核对来源与适用边界",
        "confirmed_claim_ids": [ref["claim_id"] for ref in candidate["evidence_refs"]],
    })
    compiled = compile_cards(candidates, reviews, sources)
    assert compiled["approved_count"] == 1
    assert compiled["cards"][0]["reviewed_by"] == "审核医师甲"


def test_approved_source_can_link_to_specific_page_on_registered_official_host(inputs):
    candidates, reviews, sources = copy.deepcopy(inputs)
    candidate = candidates["cards"][0]
    candidate["evidence_complete"] = True
    for index, ref in enumerate(candidate["evidence_refs"], start=1):
        ref["source_url"] = f"https://ydz.chp.org.cn/detail/{index}"
        ref["source_location"] = f"桂枝词条第 {index} 项"
    review = reviews["reviews"][0]
    review.update({
        "decision": "approved",
        "candidate_sha256": candidate_sha256(candidate),
        "reviewer_role": "doctor",
        "reviewed_by": "审核医师甲",
        "reviewed_at": "2026-09-28T10:00:00+08:00",
        "review_comment": "逐条核对来源与适用边界",
        "confirmed_claim_ids": [ref["claim_id"] for ref in candidate["evidence_refs"]],
    })
    compiled = compile_cards(candidates, reviews, sources)
    assert compiled["approved_count"] == 1


@pytest.mark.parametrize("mutation", ["hash", "role", "claim", "evidence"])
def test_invalid_approval_is_rejected(inputs, mutation):
    candidates, reviews, sources = copy.deepcopy(inputs)
    candidate = candidates["cards"][0]
    candidate["evidence_complete"] = True
    review = reviews["reviews"][0]
    review.update({
        "decision": "approved",
        "candidate_sha256": candidate_sha256(candidate),
        "reviewer_role": "doctor",
        "reviewed_by": "审核医师甲",
        "reviewed_at": "2026-09-28T10:00:00+08:00",
        "review_comment": "已核对",
        "confirmed_claim_ids": [ref["claim_id"] for ref in candidate["evidence_refs"]],
    })
    if mutation == "hash":
        review["candidate_sha256"] = "0" * 64
    elif mutation == "role":
        review["reviewer_role"] = "operator"
    elif mutation == "claim":
        review["confirmed_claim_ids"] = []
    else:
        candidate["evidence_complete"] = False
    with pytest.raises(ValueError):
        compile_cards(candidates, reviews, sources)


@pytest.mark.parametrize("mutation", ["duplicate_id", "unknown_source", "invalid_url"])
def test_candidate_integrity_is_checked(inputs, mutation):
    candidates, reviews, sources = copy.deepcopy(inputs)
    if mutation == "duplicate_id":
        candidates["cards"].append(copy.deepcopy(candidates["cards"][0]))
    elif mutation == "unknown_source":
        candidates["cards"][0]["source_ids"] = ["src-missing"]
    else:
        candidates["cards"][0]["evidence_refs"][0]["source_url"] = "https://example.com/source"
    with pytest.raises(ValueError):
        compile_cards(candidates, reviews, sources)
