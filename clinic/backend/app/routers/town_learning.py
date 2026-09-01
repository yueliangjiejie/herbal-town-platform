import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models import KnowledgeItem, KnowledgeOutputCandidate, ReviewTask, TownLearningRecord, User
from app.schemas import KnowledgeOutputCandidateCreate, TownLearningRecordCreate, ok
from app.routers.town import APPROVED_KNOWLEDGE, _knowledge_item_summary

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


def _candidate_payload(row: KnowledgeOutputCandidate):
    return {
        "id": row.id,
        "city_id": row.city_id,
        "npc_name": row.npc_name,
        "title": row.title,
        "output_text": row.output_text,
        "knowledge_ids": json.loads(row.source_ids_json or "[]"),
        "source_ids": json.loads(row.source_ids_json or "[]"),
        "source_titles": json.loads(row.source_titles_json or "[]"),
        "knowledge_versions": json.loads(row.knowledge_versions_json or "[]"),
        "status": row.status,
        "status_label": {0: "草稿", 1: "待审核", 2: "已通过", 3: "已驳回"}.get(row.status, "未知"),
        "safety_notice": row.safety_notice,
        "created_at": row.created_at.isoformat(),
        "health_data_shared": False,
    }


def _approved_items(db: Session, knowledge_ids: list[str]):
    wanted = {str(item).strip() for item in knowledge_ids if str(item).strip()}
    builtins = [item for item in APPROVED_KNOWLEDGE if item["id"] in wanted]
    numeric = [int(item) for item in wanted if item.isdigit()]
    rows = db.scalars(select(KnowledgeItem).where(KnowledgeItem.status == 2, KnowledgeItem.id.in_(numeric))).all() if numeric else []
    db_items = [{"id": str(item.id), "title": item.title, "summary": _knowledge_item_summary(item), "source": item.source, "version": item.version} for item in rows]
    return builtins + db_items


@router.get("/knowledge-output-candidates")
def output_candidates(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(KnowledgeOutputCandidate).where(KnowledgeOutputCandidate.user_id == user.id).order_by(KnowledgeOutputCandidate.id.desc()).limit(100)).all()
    return ok({"items": [_candidate_payload(row) for row in rows], "total": len(rows), "notice": "成果先作为草稿保存，审核通过后才能进入知识库。"})


@router.post("/knowledge-output-candidates")
def create_output_candidate(body: KnowledgeOutputCandidateCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    items = _approved_items(db, body.knowledge_ids)
    if not items:
        raise HTTPException(422, "成果必须引用至少一条当前已审核知识卡")
    ids = [str(item["id"]) for item in items]
    titles = [str(item["title"]) for item in items]
    versions = [str(item.get("version", "未标注")) for item in items]
    row = KnowledgeOutputCandidate(
        user_id=user.id, city_id=body.city_id.strip().lower(), npc_name=body.npc_name.strip(),
        title=body.title.strip(), output_text=body.output_text.strip(),
        source_ids_json=json.dumps(ids, ensure_ascii=False), source_titles_json=json.dumps(titles, ensure_ascii=False),
        knowledge_versions_json=json.dumps(versions, ensure_ascii=False),
    )
    db.add(row); db.commit(); db.refresh(row)
    return ok(_candidate_payload(row), msg="知识学习成果已保存为草稿，尚未公开")


@router.post("/knowledge-output-candidates/{candidate_id}/submit")
def submit_output_candidate(candidate_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.scalar(select(KnowledgeOutputCandidate).where(KnowledgeOutputCandidate.id == candidate_id, KnowledgeOutputCandidate.user_id == user.id))
    if not row:
        raise HTTPException(404, "知识成果不存在")
    if row.status != 0:
        raise HTTPException(409, "只有草稿可以提交审核")
    row.status = 1
    db.add(ReviewTask(resource_type="knowledge-output", resource_id=row.id, submitter_id=user.id))
    db.commit(); db.refresh(row)
    return ok(_candidate_payload(row), msg="知识成果已提交运营审核")
