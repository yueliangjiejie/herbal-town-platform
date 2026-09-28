import json
from pathlib import Path

import pytest

from build_food_medicinal_cards import build_cards, validate_complete_review_snapshot


CATALOG = Path(__file__).resolve().parents[1] / "catalog" / "food_medicinal_materials_106.json"
VERIFICATION = Path(__file__).resolve().parents[1] / "catalog" / "food_medicinal_materials_106_verification.json"
COMPILED_CARDS = Path(__file__).resolve().parents[1].parent / "clinic" / "backend" / "app" / "data" / "food_medicinal_cards.json"


def test_food_medicinal_catalog_has_four_batches_and_106_unique_items():
    payload = json.loads(CATALOG.read_text(encoding="utf-8"))
    batches = payload["batches"]
    items = [name for batch in batches for name in batch["items"]]

    assert [len(batch["items"]) for batch in batches] == [87, 6, 9, 4]
    assert len(items) == 106
    assert len(set(items)) == 106
    assert payload["status"] == "pending_review"


def test_restricted_2019_batch_keeps_spice_boundary():
    payload = json.loads(CATALOG.read_text(encoding="utf-8"))
    batch = next(item for item in payload["batches"] if item["batch_id"] == "2019-8")

    assert "仅作为香辛料和调味品使用" in batch["food_scope"]
    assert batch["source_id"] == "src-food-medicinal-materials-nhc-2019-6"


def test_automated_verification_never_counts_as_human_publication():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    cards = json.loads(COMPILED_CARDS.read_text(encoding="utf-8"))

    assert verification["summary"] == {
        "total": 106,
        "exact_match": 85,
        "needs_human_review": 21,
        "pending_review": 106,
    }
    assert all(record["review_status"] == "pending_review" for record in verification["records"])
    assert cards["approved_count"] == 0
    assert cards["status"] == "awaiting_human_review"
    assert cards["cards"] == []


def test_human_review_snapshot_marks_every_item_in_review_explicitly():
    snapshot = json.loads((CATALOG.parent / "food_medicinal_review_decisions.json").read_text(encoding="utf-8"))
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))

    assert snapshot["catalog_id"] == "food-medicinal-materials-106"
    assert snapshot["approved_count"] == 0
    assert len(snapshot["reviews"]) == 106
    assert all(review["decision"] == "in_review" for review in snapshot["reviews"])
    validate_complete_review_snapshot(verification, snapshot)


def test_review_snapshot_requires_every_catalog_item_once():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    snapshot = json.loads((CATALOG.parent / "food_medicinal_review_decisions.json").read_text(encoding="utf-8"))
    with pytest.raises(ValueError, match="逐条包含 106"):
        validate_complete_review_snapshot(verification, {**snapshot, "reviews": snapshot["reviews"][:-1]})


def test_complete_human_review_can_be_compiled_with_audit_fields():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    record = verification["records"][0]
    review = {
        "catalog_item_id": record["catalog_item_id"],
        "decision": "approved",
        "official_title": record["name"],
        "official_entry_id": record.get("entry_id"),
        "official_url": record.get("source_url"),
        "pharmacopoeia_version": record["official_database"],
        "origin": "人工复核的基原",
        "medicinal_part": "人工复核的部位",
        "material_form": "人工复核的形态边界",
        "food_scope_confirmation": "人工复核的食品范围",
        "review_comment": "人工复核意见",
        "reviewed_by": "reviewer",
        "reviewer_role": "doctor",
        "reviewed_at": "2026-09-03T10:00:00",
    }

    cards = build_cards(verification, {"reviews": [review]})

    assert len(cards) == 1
    assert cards[0]["reviewed_by"] == "reviewer"
    assert cards[0]["review_basis"] == "human_evidence_review"
    assert len(cards[0]["sections"]) == 5


def test_invalid_human_review_cannot_be_compiled():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    record = verification["records"][0]
    review = {
        "catalog_item_id": record["catalog_item_id"],
        "decision": "approved",
        "official_title": record["name"],
        "official_url": "https://example.com/not-an-official-entry",
        "pharmacopoeia_version": record["official_database"],
        "origin": " ",
        "medicinal_part": "人工复核的部位",
        "material_form": "人工复核的形态边界",
        "food_scope_confirmation": "人工复核的食品范围",
        "review_comment": "人工复核意见",
        "reviewed_by": "reviewer",
        "reviewer_role": "doctor",
        "reviewed_at": "2026-09-03T10:00:00",
    }

    with pytest.raises(ValueError, match="字段不完整或药典链接无效"):
        build_cards(verification, {"reviews": [review]})


def test_invalid_review_timestamp_and_snapshot_count_cannot_be_compiled():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    record = verification["records"][0]
    review = {
        "catalog_item_id": record["catalog_item_id"],
        "decision": "approved",
        "official_title": record["name"],
        "official_url": record["source_url"],
        "pharmacopoeia_version": record["official_database"],
        "origin": "人工复核的基原",
        "medicinal_part": "人工复核的部位",
        "material_form": "人工复核的形态边界",
        "food_scope_confirmation": "人工复核的食品范围",
        "review_comment": "人工复核意见",
        "reviewed_by": "reviewer",
        "reviewer_role": "doctor",
        "reviewed_at": "not-a-date",
    }
    with pytest.raises(ValueError, match="字段不完整或药典链接无效"):
        build_cards(verification, {"reviews": [review]})

    review["reviewed_at"] = "2026-09-03T10:00:00"
    with pytest.raises(ValueError, match="审核快照数量不一致"):
        build_cards(verification, {"approved_count": 0, "reviews": [review]})


def test_duplicate_review_decisions_for_one_catalog_item_are_rejected():
    verification = json.loads(VERIFICATION.read_text(encoding="utf-8"))
    record = verification["records"][0]
    review = {
        "catalog_item_id": record["catalog_item_id"],
        "decision": "rejected",
    }
    with pytest.raises(ValueError, match="重复目录条目"):
        build_cards(verification, {"reviews": [review, review]})
