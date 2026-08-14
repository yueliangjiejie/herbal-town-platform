from types import SimpleNamespace

from app.services.food_memory_review import pre_review_food_memory


def memory(**overrides):
    values = {
        "province": "广西壮族自治区",
        "hometown": "南宁市",
        "title": "外婆的八角鸡汤",
        "story": "逢年过节，家里人会一起炖这道汤。",
        "ingredients": ["鸡肉", "八角"],
        "steps": "鸡肉焯水后加入八角，小火炖熟。",
        "source_note": "家庭饮食记忆",
        "share_consent": True,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def test_pre_review_keeps_human_publish_gate():
    result = pre_review_food_memory(memory())
    assert result["recommendation"] == "manual_review"
    assert result["blockers"] == []


def test_pre_review_blocks_medical_claim_and_missing_consent():
    result = pre_review_food_memory(memory(title="治疗失眠汤", share_consent=False))
    assert result["recommendation"] == "reject"
    assert len(result["blockers"]) == 2
