"""家乡药膳投稿的规则预审；最终发布决定始终由管理员作出。"""

from __future__ import annotations

from dataclasses import dataclass, asdict


FORBIDDEN_CLAIMS = ("治疗", "根治", "抗癌", "降糖", "降血压", "减肥保证", "壮阳", "抗病毒", "替代药物")


@dataclass(frozen=True)
class ReviewCheck:
    key: str
    passed: bool
    level: str
    message: str


def pre_review_food_memory(item) -> dict:
    text = " ".join((item.title, item.story, item.steps, item.source_note, *(item.ingredients or [])))
    claim = next((term for term in FORBIDDEN_CLAIMS if term in text), None)
    checks = [
        ReviewCheck("location", bool(item.province.strip() and item.hometown.strip()), "block", "省份和家乡城市已填写"),
        ReviewCheck("consent", bool(item.share_consent), "block", "投稿人已确认文字与图片分享权"),
        ReviewCheck("medical_claim", claim is None, "block", "未发现疾病治疗或功效保证表述"),
        ReviewCheck("ingredients", bool(item.ingredients), "warn", "已填写主要食材"),
        ReviewCheck("story", len(item.story.strip()) >= 10, "warn", "家乡故事不少于 10 个字"),
        ReviewCheck("steps", len(item.steps.strip()) >= 10, "warn", "制作步骤不少于 10 个字"),
    ]
    blockers = [check.message for check in checks if check.level == "block" and not check.passed]
    warnings = [check.message for check in checks if check.level == "warn" and not check.passed]
    return {
        "agent": "food-memory-reviewer-v1",
        "recommendation": "reject" if blockers else "manual_review",
        "summary": "存在发布阻断项" if blockers else "规则预审通过，等待管理员核对事实、版权与地方归属",
        "blockers": blockers,
        "warnings": warnings,
        "checks": [asdict(check) for check in checks],
    }
