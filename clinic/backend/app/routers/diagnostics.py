import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user, get_db
from app.models import ReviewTask, TongueReport, User
from app.schemas import ConstitutionAnswers, PpgInput, PulseInput, TongueReportCreate, ok
from app.services.constitutions import QUESTIONS, assess
from app.services.ppg import analyze_ppg
from app.services.pulse_knowledge import PULSES, list_pulses

router = APIRouter(prefix="/api", tags=["四诊辅助"])

@router.post("/tongue-reports/analyze")
def tongue(image_path: str, user: User = Depends(get_current_user)):
    return ok({"id": 1, "image_path": image_path, "quality": {"status": "manual_review", "message": "已收到舌象，请在自然光下核对色偏并由老中医复核。"}, "tongue_body": {}, "coating": {}, "review_status": 0, "notice": "当前版本不伪造自动舌诊结论。"})

@router.post("/tongue-reports")
def create_tongue_report(body: TongueReportCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    report = TongueReport(user_id=user.id, consultation_id=body.consultation_id, image_path=body.image_path,
                          quality_json=json.dumps({"status": "user_observation", "message": "已记录用户自主观察，等待老中医复核。"}, ensure_ascii=False),
                          observations_json=json.dumps(body.observations.model_dump(), ensure_ascii=False))
    db.add(report); db.flush(); db.add(ReviewTask(resource_type="tongue", resource_id=report.id, submitter_id=user.id)); db.commit(); db.refresh(report)
    return ok(serialize_tongue(report), "舌象观察已提交复核")

@router.get("/tongue-reports")
def list_tongue_reports(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = select(TongueReport).order_by(TongueReport.id.desc())
    if user.role not in ("admin", "doctor"): query = query.where(TongueReport.user_id == user.id)
    return ok({"items": [serialize_tongue(item) for item in db.scalars(query.limit(50)).all()]})

def serialize_tongue(item: TongueReport):
    return {"id": item.id, "image_path": item.image_path, "quality": json.loads(item.quality_json), "observations": json.loads(item.observations_json),
            "review_status": item.review_status, "created_at": item.created_at.isoformat(), "notice": "这是用户自主观察记录，不是图像 AI 识别或诊断。"}

@router.post("/pulse-assessments")
def pulse(body: PulseInput, user: User = Depends(get_current_user)):
    candidates = []
    if body.rate > 90: candidates.append({"name": "数脉", "reason": "自测脉率偏快"})
    if body.rate < 60: candidates.append({"name": "迟脉", "reason": "自测脉率偏慢"})
    if body.position == "浮": candidates.append({"name": "浮脉", "reason": "轻取即得的自测描述"})
    if body.position == "沉": candidates.append({"name": "沉脉", "reason": "重按始得的自测描述"})
    return ok({"rate": body.rate, "candidates": candidates or [{"name": "平脉待辨", "reason": "信息不足"}], "notice": "自测不能替代中医师三部九候切脉。"})

@router.post("/ppg/analyze")
def ppg(body: PpgInput, user: User = Depends(get_current_user)):
    return ok(analyze_ppg(body.samples, body.sampling_rate))

@router.get("/pulses")
def pulses(category: str = "", keyword: str = "", user: User = Depends(get_current_user)):
    items = list_pulses(category, keyword)
    return ok({"total": len(items), "categories": sorted({item["category"] for item in PULSES}), "items": items})

@router.get("/pulses/{name}")
def pulse_detail(name: str, user: User = Depends(get_current_user)):
    item = next((item for item in PULSES if item["name"] == name), None)
    if not item:
        raise HTTPException(404, "脉象条目不存在")
    return ok(item)

@router.get("/constitutions/questionnaire")
def questionnaire(user: User = Depends(get_current_user)):
    return ok({"version": "2026.1", "scale": {"min": 0, "max": 5}, "questions": QUESTIONS})

@router.post("/constitutions/assess")
def constitution(body: ConstitutionAnswers, user: User = Depends(get_current_user)):
    return ok(assess(body.answers))
