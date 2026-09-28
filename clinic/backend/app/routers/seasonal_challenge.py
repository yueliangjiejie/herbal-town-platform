"""季节主题挑战意向登记：用于验证需求，不创建订单或收费。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_roles
from app.models import TownSeasonalChallengeIntent, User
from app.schemas import TownSeasonalChallengeIntentCreate, ok

router = APIRouter(prefix="/api/town/seasonal-challenge", tags=["季节主题挑战"])

CHALLENGE = {
    "challenge_id": "autumn-2026",
    "title": "2026 秋季本草药膳漫游挑战",
    "price_cents": 3900,
    "price_label": "¥39/季（意向实验价）",
    "status": "intent_test",
    # 权益只列已实现项；未上线权益必须标注"规划中"，见 docs/business/pricing-plan.md 第九节
    "benefits": [
        "季节主题城市漫游任务（研习地图自评打卡）",
        "节气与药膳学习卡（完成专业审核后开放）",
        "个人挑战记录与 NPC 学习足迹",
        "单元学习纪念卡（支持保存为图片）",
    ],
    "notice": "意向测试：当前未开放支付，不会扣款、不创建订单；正式开放前将再次确认内容与价格。",
}


def _intent(db: Session, user_id: int):
    return db.scalar(select(TownSeasonalChallengeIntent).where(
        TownSeasonalChallengeIntent.user_id == user_id,
        TownSeasonalChallengeIntent.challenge_id == CHALLENGE["challenge_id"],
    ))


@router.get("")
def challenge_detail():
    return ok(CHALLENGE)


@router.get("/intent")
def current_intent(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = _intent(db, user.id)
    return ok({"registered": bool(row and row.contact), "intent_id": row.id if row else None, **CHALLENGE})


@router.post("/intent")
def register_intent(body: TownSeasonalChallengeIntentCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not body.consent:
        raise HTTPException(422, "请先确认这是不扣款的付费意向登记")
    row = _intent(db, user.id)
    if not row:
        row = TownSeasonalChallengeIntent(
            user_id=user.id,
            challenge_id=CHALLENGE["challenge_id"],
            title=CHALLENGE["title"],
            price_cents=CHALLENGE["price_cents"],
            consent_version="intent-v1",
            contact=body.contact,
            contact_consent_version="contact-v1",
        )
        db.add(row)
    else:
        row.contact = body.contact
        row.contact_consent_version = "contact-v1"
    db.commit()
    db.refresh(row)
    return ok({"registered": True, "intent_id": row.id, **CHALLENGE}, msg="已登记季节主题挑战付费意向")


@router.get("/intents/summary")
def intent_summary(db: Session = Depends(get_db), _: User = Depends(require_roles("admin", "operator"))):
    total = db.scalar(select(func.count(TownSeasonalChallengeIntent.id)).where(
        TownSeasonalChallengeIntent.challenge_id == CHALLENGE["challenge_id"]
    )) or 0
    return ok({"challenge_id": CHALLENGE["challenge_id"], "price_cents": CHALLENGE["price_cents"], "intent_count": total})


@router.get("/intents")
def intent_list(db: Session = Depends(get_db), _: User = Depends(require_roles("admin", "operator"))):
    rows = db.scalars(select(TownSeasonalChallengeIntent).where(
        TownSeasonalChallengeIntent.challenge_id == CHALLENGE["challenge_id"]
    ).order_by(TownSeasonalChallengeIntent.created_at.desc())).all()
    return ok({"items": [{
        "id": row.id,
        "contact": row.contact,
        "created_at": row.created_at.isoformat(),
        "price_cents": row.price_cents,
    } for row in rows if row.contact], "total": len(rows)})
