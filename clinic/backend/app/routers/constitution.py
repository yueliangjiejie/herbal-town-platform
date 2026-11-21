"""体质测评（GB/T 46939-2025 简化量表）——复核门禁下的候选功能。

- 量表数据：app/data/constitution_questions.json（29 题转写，pending_review）
- 判定阈值：沿用 2009 版公开规则占位，须按 2025 版官方文本核验后锁定（见 src-gbt-46939-2025 待核说明）
- 公开侧门禁（2026-11-21 拍板，四项齐备前接口恒 503）：
  1. 老中医复核通过（量表与判定表述）；
  2. 隐私政策上线（含敏感个人信息告知与本功能单独同意条款）；
  3. 评测入口的单独同意交互 + 同意记录上线；
  4. 管理员显式开启。
- 同意记录：版本号单一来源 HEALGARDENS_PRIVACY_VERSION（环境变量/配置）；配置为空时拒绝写入，
  不允许回落硬编码（对接约定 docs/同意记录与政策版本-对接约定-20261121.md）。
  前端通过 GET policy-version 读取同一来源展示，前后端同源不漂移。
- 输出边界：仅返回标准化分类判定与文化科普定位，不输出调理建议；结果为登录用户本人的健康相关信息，
  服务端不做持久化（持久化属健康档案范畴，另行立项）。同意记录本身是合规问责记录（user_id/时间戳/版本），非健康数据。
"""

import json
import os
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, select
from sqlalchemy.orm import Mapped, mapped_column, Session

from app.core.database import Base
from app.core.deps import get_current_user, get_db
from app.models import User

# 公开侧门禁：老中医复核 + 隐私政策上线 + 同意交互 + 管理员显式开启后才切换为 True
CONSTITUTION_ASSESSMENT_ENABLED = False

# 判定阈值（占位 = GB/T 2009 公开规则；2025 版官方文本核验后更新）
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

FEATURE = "constitution_assessment"


def _policy_version() -> str:
    """政策版本单一来源：settings.privacy_policy_version 优先，其次环境变量；均为空视为未配置。"""
    from app.core.config import settings
    v = getattr(settings, "privacy_policy_version", None) or os.environ.get("HEALGARDENS_PRIVACY_VERSION", "")
    return (v or "").strip()


class ConsentRecord(Base):
    """单独同意的合规问责记录（user_id / 时间戳 / 政策版本），非健康数据。"""

    __tablename__ = "consent_records"
    __table_args__ = (UniqueConstraint("user_id", "feature", "policy_version", name="uq_consent_user_feature_version"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    feature: Mapped[str] = mapped_column(String(64), index=True)
    policy_version: Mapped[str] = mapped_column(String(32), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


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


def _require_consent(db: Session, user: User) -> str:
    """开关开启后的第二道门：核验本人已有当前版本的单独同意记录。返回已记录的政策版本。"""
    version = _policy_version()
    if not version:
        raise HTTPException(503, "隐私政策版本未配置，暂未开放")
    rec = db.scalar(
        select(ConsentRecord)
        .where(
            ConsentRecord.user_id == user.id,
            ConsentRecord.feature == FEATURE,
            ConsentRecord.policy_version == version,
        )
        .order_by(ConsentRecord.created_at.desc())
        .limit(1)
    )
    if rec is None:
        raise HTTPException(428, "需先完成隐私政策的单独同意，方可使用体质测评")
    return version


@router.get("/policy-version")
def policy_version():
    """前端展示与后端记录读同一个版本来源（对接约定：版本号同源）。"""
    return {"code": 200, "msg": "success", "data": {"policy_version": _policy_version()}}


@router.post("/consent")
def record_consent(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """记录本人对当前政策版本的单独同意（幂等：同一版本重复记录不产生新行）。"""
    version = _policy_version()
    if not version:
        raise HTTPException(409, "隐私政策版本未配置，拒绝记录同意")
    existing = db.scalar(
        select(ConsentRecord).where(
            ConsentRecord.user_id == user.id,
            ConsentRecord.feature == FEATURE,
            ConsentRecord.policy_version == version,
        )
    )
    if existing is not None:
        return {"code": 200, "msg": "success", "data": {"consented": True, "policy_version": version, "recorded": False}}
    db.add(ConsentRecord(user_id=user.id, feature=FEATURE, policy_version=version))
    db.commit()
    return {"code": 200, "msg": "success", "data": {"consented": True, "policy_version": version, "recorded": True}}


@router.get("/consent/status")
def consent_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    version = _policy_version()
    rec = db.scalar(
        select(ConsentRecord)
        .where(
            ConsentRecord.user_id == user.id,
            ConsentRecord.feature == FEATURE,
            ConsentRecord.policy_version == version,
        )
        .order_by(ConsentRecord.created_at.desc())
        .limit(1)
    ) if version else None
    return {"code": 200, "msg": "success", "data": {"policy_version": version, "consented": rec is not None, "assessment_enabled": CONSTITUTION_ASSESSMENT_ENABLED}}


@router.post("/assess")
def constitution_assess(body: AssessmentRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not CONSTITUTION_ASSESSMENT_ENABLED:
        raise HTTPException(503, "体质测评尚未开放：需完成内容复核、隐私政策上线与用户单独同意交互后开放")
    _require_consent(db, user)
    return {"code": 200, "msg": "success", "data": assess(body.answers)}
