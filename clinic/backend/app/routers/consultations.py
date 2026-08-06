from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user, get_db, require_roles
from app.models import Consultation, ConsultationMessage, DifferentiationReport, User
from app.schemas import ConsultationCreate, MessageCreate, ok
from app.services.diagnosis import build_report, has_red_flag, next_question, structure_report

router = APIRouter(prefix="/api/consultations", tags=["问诊"])

def visible(query, user: User):
    return query if user.role in ("admin", "doctor") else query.where(Consultation.user_id == user.id)

@router.get("")
def list_items(page: int = 1, page_size: int = Query(10, le=100), keyword: str = "", db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    base = select(Consultation)
    if keyword: base = base.where(Consultation.chief_complaint.contains(keyword))
    base = visible(base, user)
    items = db.scalars(base.order_by(Consultation.id.desc()).offset((page-1)*page_size).limit(page_size)).all()
    count_q = visible(select(func.count()).select_from(Consultation), user)
    return ok({"total": db.scalar(count_q), "items": [serialize(x) for x in items], "page": page, "page_size": page_size})

@router.post("")
def create(body: ConsultationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    flag = has_red_flag(body.chief_complaint)
    item = Consultation(user_id=user.id, chief_complaint=body.chief_complaint, safety_level="critical" if flag else "low")
    db.add(item); db.flush()
    prompt = "检测到可能的急症信号，请立即联系 120 或前往急诊，不要继续在线自测。" if flag else next_question(0)
    db.add(ConsultationMessage(consultation_id=item.id, sender="assistant", content=prompt)); db.commit(); db.refresh(item)
    return ok({**serialize(item), "next_question": prompt})

@router.get("/{item_id}")
def detail(item_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(Consultation, item_id)
    if not item or (user.role not in ("admin", "doctor") and item.user_id != user.id): raise HTTPException(404, "问诊不存在")
    messages = db.scalars(select(ConsultationMessage).where(ConsultationMessage.consultation_id == item_id)).all()
    report = db.scalar(select(DifferentiationReport).where(DifferentiationReport.consultation_id == item_id))
    return ok({**serialize(item), "messages": [{"sender": m.sender, "content": m.content, "created_at": m.created_at.isoformat()} for m in messages], "report": report_data(report) if report else None})

@router.post("/{item_id}/messages")
def message(item_id: int, body: MessageCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(Consultation, item_id)
    if not item or item.user_id != user.id: raise HTTPException(404, "问诊不存在")
    flag = has_red_flag(body.content)
    db.add(ConsultationMessage(consultation_id=item.id, sender="user", content=body.content))
    count = db.scalar(select(func.count()).select_from(ConsultationMessage).where(ConsultationMessage.consultation_id == item.id)) or 0
    reply = "检测到急症风险，请立即就医或拨打 120。" if flag else next_question(count // 2)
    if flag: item.safety_level = "critical"
    db.add(ConsultationMessage(consultation_id=item.id, sender="assistant", content=reply)); db.commit()
    return ok({"next_question": reply, "safety_level": item.safety_level})

@router.post("/{item_id}/complete")
def complete(item_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.get(Consultation, item_id)
    if not item or item.user_id != user.id: raise HTTPException(404, "问诊不存在")
    existing = db.scalar(select(DifferentiationReport).where(DifferentiationReport.consultation_id == item.id))
    if existing:
        return ok(report_data(existing), "辨证草稿已存在")
    messages = db.scalars(select(ConsultationMessage).where(ConsultationMessage.consultation_id == item.id, ConsultationMessage.sender == "user")).all()
    draft = build_report(" ".join([item.chief_complaint] + [m.content for m in messages]))
    report = DifferentiationReport(consultation_id=item.id, **draft, safety_notice="本结果仅用于中医学习与辨证思路梳理，不是诊断、处方或用药建议。")
    db.add(report); item.status = 1; item.current_stage = "review"; db.commit(); db.refresh(report)
    return ok(report_data(report))

@router.post("/reports/{report_id}/review", include_in_schema=False)
def review(report_id: int, approved: bool, comment: str = "", db: Session = Depends(get_db), doctor: User = Depends(require_roles("doctor", "admin"))):
    report = db.get(DifferentiationReport, report_id)
    if not report: raise HTTPException(404, "报告不存在")
    report.review_status = 1 if approved else 2; report.reviewer_id = doctor.id
    if comment: report.counterevidence = comment
    db.commit(); return ok(report_data(report))

def serialize(x):
    return {"id": x.id, "chief_complaint": x.chief_complaint, "status": x.status, "current_stage": x.current_stage, "safety_level": x.safety_level, "created_at": x.created_at.isoformat()}

def report_data(x):
    return {"id": x.id, "syndrome": x.syndrome, "evidence": x.evidence, "counterevidence": x.counterevidence, **structure_report(x.evidence, x.counterevidence), "safety_notice": x.safety_notice, "review_status": x.review_status}
