"""体质测评（GB/T 46939-2025 简化量表）——复核门禁下的候选功能。

- 量表数据：app/data/constitution_questions.json（29 题转写，pending_review）
- 判定阈值：沿用 2009 版公开规则占位，须按 2025 版官方文本核验后锁定（见 src-gbt-46939-2025 待核说明）
- 公开侧门禁（四道闸门之外的启用前置，2026-11-21 拍板）：
  1. 老中医复核通过（量表与判定表述）；
  2. 隐私政策上线（含敏感个人信息告知与本功能单独同意条款）；
  3. 评测入口的单独同意交互 + 同意记录上线；
  4. 管理员显式开启。
  四项齐备前，接口返回 503。
- 输出边界：仅返回标准化分类判定与文化科普定位，不输出调理建议；结果为登录用户本人的健康相关信息，
  服务端不做持久化（持久化属健康档案范畴，另行立项）。
"""

import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.models import User
from app.routers.auth import get_current_user

# 公开侧门禁：老中医复核通过 + 管理员显式开启后才切换为 True
CONSTITUTION_ASSESSMENT_ENABLED = False

# 判定阈值（占位 = GB/T 2009 公开规则；2025 版官方文本核验后更新）
CONVERTED_MIN, CONVERTED_MAX = 0.0, 100.0
PIANPO_IS = 40.0          # 偏颇体质转化分 ≥ 40 判"是"
PIANPO_TEND = 30.0        # 30–39 判"倾向是"
PINGHE_IS = 60.0          # 平和质转化分 ≥ 60 且其余全部 < 30 判"是"
PINGHE_BASIC = 50.0       # 平和质 ≥ 50 且其余全部 < 40 判"基本是"（2009 版规则）

_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "constitution_questions.json"
_QUESTIONS = json.loads(_DATA_PATH.read_text(encoding="utf8"))
_BY_ID = {q["id"]: q for q in _QUESTIONS["questions"]}
_CATEGORIES = list(dict.fromkeys(q["category"] for q in _QUESTIONS["questions"]))
_PINGHE = "平和质"
_PIANPO = [c for c in _CATEGORIES if c != _PINGHE]

router = APIRouter(prefix="/api/town/constitution", tags=["constitution"])

DISCLAIMER = (
    "体质分类结果来自国标自评量表的标准化描述，属传统理论范畴的文化科普，"
    "不构成体质诊断或健康建议；个体化调理请咨询执业医师。"
)


class Answer(BaseModel):
    question_id: str
    value: int = Field(ge=1, le=5)


class AssessmentRequest(BaseModel):
    answers: list[Answer] = Field(min_length=1)


def _converted(raw: float, n: int) -> float:
    """转化分 = (原始分 - 条目数) / (条目数 × 4) × 100，区间 [0, 100]。"""
    if n <= 0:
        return 0.0
    return round((raw - n) / (n * 4) * 100, 1)


def assess(answers: list[Answer]) -> dict:
    if len(answers) != len(_QUESTIONS["questions"]):
        raise HTTPException(422, f"需回答全部 {len(_QUESTIONS['questions'])} 题")
    raw_by_cat: dict[str, list[int]] = {c: [] for c in _CATEGORIES}
    seen: set[str] = set()
    for a in answers:
        q = _BY_ID.get(a.question_id)
        if q is None or a.question_id in seen:
            raise HTTPException(422, f"题目无效或重复：{a.question_id}")
        if not any(o["value"] == a.value for o in q["options"]):
            raise HTTPException(422, f"选项值无效：{a.question_id}")
        seen.add(a.question_id)
        raw_by_cat[q["category"]].append(a.value)

    results = []
    converted_by_cat: dict[str, float] = {}
    for cat in _CATEGORIES:
        vals = raw_by_cat[cat]
        raw = sum(vals)
        conv = _converted(raw, len(vals))
        converted_by_cat[cat] = conv
        if cat == _PINGHE:
            continue
        verdict = "是" if conv >= PIANPO_IS else ("倾向是" if conv >= PIANPO_TEND else "否")
        results.append({"category": cat, "raw": raw, "converted": conv, "verdict": verdict})

    pinghe_conv = converted_by_cat[_PINGHE]
    pianpo_max = max(converted_by_cat[c] for c in _PIANPO)
    if pinghe_conv >= PINGHE_IS and pianpo_max < PIANPO_TEND:
        pinghe_verdict = "是"
    elif pinghe_conv >= PINGHE_BASIC and pianpo_max < PIANPO_IS:
        pinghe_verdict = "基本是"
    else:
        pinghe_verdict = "否"
    results.append({"category": _PINGHE, "raw": sum(raw_by_cat[_PINGHE]), "converted": pinghe_conv, "verdict": pinghe_verdict})

    dominant = [r["category"] for r in results if r["category"] != _PINGHE and r["verdict"] == "是"]
    dominant_tend = [r["category"] for r in results if r["category"] != _PINGHE and r["verdict"] == "倾向是"]

    return {
        "results": results,
        "pinghe_verdict": pinghe_verdict,
        "dominant": dominant,
        "dominant_tendency": dominant_tend,
        "disclaimer": DISCLAIMER,
        "source_ids": _QUESTIONS.get("source_ids", []),
        "assessment_status": "pending_review",
    }


@router.post("/assess")
def constitution_assess(body: AssessmentRequest, user: User = Depends(get_current_user)):
    if not CONSTITUTION_ASSESSMENT_ENABLED:
        raise HTTPException(503, "体质测评尚未开放：需完成内容复核、隐私政策上线与用户单独同意交互后开放")
    return {"code": 200, "msg": "success", "data": assess(body.answers)}
