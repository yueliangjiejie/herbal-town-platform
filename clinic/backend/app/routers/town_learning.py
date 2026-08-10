import json

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models import TownLearningRecord, User
from app.schemas import TownLearningRecordCreate, ok

router = APIRouter(prefix="/api/town/learning-records", tags=["小镇学习记录"])


def _payload(row: TownLearningRecord):
    return {
        "id": row.id,
        "city_id": row.city_id,
        "npc_name": row.npc_name,
        "knowledge_titles": json.loads(row.knowledge_titles_json or "[]"),
        "sources": json.loads(row.sources_json or "[]"),
        "created_at": row.created_at.isoformat(),
        "health_data_shared": False,
    }


@router.get("")
def learning_records(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(
        select(TownLearningRecord)
        .where(TownLearningRecord.user_id == user.id)
        .order_by(TownLearningRecord.id.desc())
        .limit(100)
    ).all()
    return ok({"items": [_payload(row) for row in rows], "total": len(rows)})


@router.post("")
def create_learning_record(body: TownLearningRecordCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    titles = list(dict.fromkeys(item.strip() for item in body.knowledge_titles if item.strip()))[:10]
    sources = list(dict.fromkeys(item.strip() for item in body.sources if item.strip()))[:10]
    row = TownLearningRecord(
        user_id=user.id,
        city_id=body.city_id.strip().lower(),
        npc_name=body.npc_name.strip(),
        knowledge_titles_json=json.dumps(titles, ensure_ascii=False),
        sources_json=json.dumps(sources, ensure_ascii=False),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return ok(_payload(row), msg="学习记录已保存")
