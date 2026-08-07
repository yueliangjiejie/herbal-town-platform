import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.deps import get_current_user, get_db, require_admin, require_roles
from app.core.security import hash_password
from app.models import Consultation, GraphRelation, KnowledgeItem, ReviewTask, TownCityAsset, TownCityFact, TownCityTemplate, TownFoodMemory, User
from app.schemas import CompatibilityCheck, GraphNamedPathQuery, GraphPathQuery, ReviewDecision, UserCreate, UserUpdate, ok
from app.services.compatibility import check
from app.services.graph_catalog import catalog_info, shortest_path, subgraph
from app.services.formulas import formula_composition

router = APIRouter(prefix="/api", tags=["平台"])

@router.post("/upload")
def upload(file: UploadFile = File(...), user: User = Depends(get_current_user)):
    ext = Path(file.filename or "file.bin").suffix.lower()
    allowed = {".jpg", ".jpeg", ".png", ".webp", ".pdf", ".csv", ".xlsx", ".md", ".txt"}
    if ext not in allowed: raise HTTPException(400, "不支持的文件类型")
    content = file.file.read(settings.max_upload_bytes + 1)
    if len(content) > settings.max_upload_bytes: raise HTTPException(413, "文件不能超过 10MB")
    image_signatures = {".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",), ".png": (b"\x89PNG\r\n\x1a\n",), ".webp": (b"RIFF",)}
    if ext in image_signatures and not any(content.startswith(sig) for sig in image_signatures[ext]):
        raise HTTPException(400, "图片内容与扩展名不匹配")
    if ext == ".pdf" and not content.startswith(b"%PDF-"): raise HTTPException(400, "无效 PDF 文件")
    target_dir = Path(settings.upload_dir); target_dir.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"; target = target_dir / name
    with target.open("wb") as output: output.write(content)
    return ok({"path": f"/uploads/{name}", "filename": file.filename})

@router.post("/compatibility/check")
def compatibility(body: CompatibilityCheck, user: User = Depends(get_current_user)):
    return ok(check(body.herbs, body.pregnant, body.allergies))

@router.get("/formulas/{formula_id}/composition")
def get_formula_composition(formula_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    result = formula_composition(db, formula_id)
    if not result: raise HTTPException(404, "方剂不存在")
    return ok(result)

@router.get("/graph")
def graph(center: str = "桂枝汤", db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    center_item = db.scalar(select(KnowledgeItem).where(KnowledgeItem.status == 2, KnowledgeItem.title == center))
    relation_query = select(GraphRelation).where(GraphRelation.status == 1)
    if center_item:
        relation_query = relation_query.where((GraphRelation.source_item_id == center_item.id) | (GraphRelation.target_item_id == center_item.id))
    relations = db.scalars(relation_query.limit(60)).all()
    ids = {x for rel in relations for x in (rel.source_item_id, rel.target_item_id)}
    items = db.scalars(select(KnowledgeItem).where(KnowledgeItem.status == 2, KnowledgeItem.id.in_(ids))).all() if ids else []
    nodes = [{"id": str(x.id), "name": x.title, "category": x.item_type} for x in items]
    links = [{"source": str(x.source_item_id), "target": str(x.target_item_id), "name": x.relation_type, "evidence": x.evidence_source} for x in relations]
    return ok({"center": center, "nodes": nodes, "links": links})

@router.get("/graph/catalog")
def graph_catalog(user: User = Depends(get_current_user)):
    return ok(catalog_info())

@router.get("/graph/subgraph")
def graph_subgraph(entity_type: str, entity_name: str, depth: int = Query(2, ge=1, le=3), user: User = Depends(get_current_user)):
    try: return ok(subgraph(entity_type, entity_name, depth))
    except ValueError as error: raise HTTPException(400, str(error))

@router.post("/graph/path/by-name")
def graph_named_path(body: GraphNamedPathQuery, user: User = Depends(get_current_user)):
    try: return ok(shortest_path(body.from_type, body.from_name, body.to_type, body.to_name))
    except ValueError as error: raise HTTPException(400, str(error))

@router.post("/graph/path")
def graph_path(body: GraphPathQuery, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if body.source_id == body.target_id:
        item = db.get(KnowledgeItem, body.source_id)
        if not item or item.status != 2: raise HTTPException(404, "知识节点不存在")
        return ok({"found": True, "nodes": [{"id": item.id, "name": item.title, "category": item.item_type}], "links": [], "depth": 0})
    relations = db.scalars(select(GraphRelation).where(GraphRelation.status == 1)).all()
    adjacency: dict[int, list[tuple[int, GraphRelation]]] = {}
    for relation in relations:
        adjacency.setdefault(relation.source_item_id, []).append((relation.target_item_id, relation))
        adjacency.setdefault(relation.target_item_id, []).append((relation.source_item_id, relation))
    queue = [(body.source_id, [])]
    visited = {body.source_id}
    path = None
    while queue:
        node_id, edges = queue.pop(0)
        if len(edges) >= body.max_depth: continue
        for next_id, relation in adjacency.get(node_id, []):
            if next_id in visited: continue
            next_edges = edges + [(node_id, next_id, relation)]
            if next_id == body.target_id:
                path = next_edges; queue = []; break
            visited.add(next_id); queue.append((next_id, next_edges))
    if path is None:
        return ok({"found": False, "nodes": [], "links": [], "depth": None})
    ids = [body.source_id] + [target for _, target, _ in path]
    items = {item.id: item for item in db.scalars(select(KnowledgeItem).where(KnowledgeItem.status == 2, KnowledgeItem.id.in_(ids))).all()}
    if len(items) != len(set(ids)): raise HTTPException(404, "路径包含不可见知识节点")
    return ok({"found": True, "nodes": [{"id": item_id, "name": items[item_id].title, "category": items[item_id].item_type} for item_id in ids],
               "links": [{"source": source, "target": target, "name": relation.relation_type, "evidence": relation.evidence_source} for source, target, relation in path], "depth": len(path)})

@router.get("/reviews")
def reviews(page: int = 1, page_size: int = Query(10, le=100), db: Session = Depends(get_db), user: User = Depends(require_roles("doctor", "admin"))):
    total = db.scalar(select(func.count()).select_from(ReviewTask))
    items = db.scalars(select(ReviewTask).order_by(ReviewTask.id.desc()).offset((page-1)*page_size).limit(page_size)).all()
    return ok({"total": total, "items": [{"id": x.id, "resource_type": x.resource_type, "resource_id": x.resource_id, "status": x.status, "comment": x.comment} for x in items], "page": page, "page_size": page_size})

@router.post("/reviews/{review_id}/approve")
def approve_review(review_id: int, body: ReviewDecision, db: Session = Depends(get_db), user: User = Depends(require_roles("doctor", "admin"))):
    return decide_review(review_id, 1, body.comment, user, db)

@router.post("/reviews/{review_id}/reject")
def reject_review(review_id: int, body: ReviewDecision, db: Session = Depends(get_db), user: User = Depends(require_roles("doctor", "admin"))):
    return decide_review(review_id, 2, body.comment, user, db)

def decide_review(review_id: int, status: int, comment: str, user: User, db: Session):
    item = db.get(ReviewTask, review_id)
    if not item: raise HTTPException(404, "审核任务不存在")
    if item.status != 0: raise HTTPException(409, "该任务已处理")
    item.status, item.comment, item.reviewer_id = status, comment, user.id
    if item.resource_type == "knowledge":
        knowledge = db.get(KnowledgeItem, item.resource_id)
        if knowledge: knowledge.status = 2 if status == 1 else 0
    db.commit(); return ok({"id": item.id, "status": item.status})

@router.get("/dashboard/metrics")
def metrics(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "doctor", "operator"))):
    daily = db.execute(select(func.date(Consultation.created_at), func.count()).group_by(func.date(Consultation.created_at)).order_by(func.date(Consultation.created_at).desc()).limit(7)).all()
    trend_map = {str(day): count for day, count in daily}
    risk_rows = db.execute(select(Consultation.safety_level, func.count()).group_by(Consultation.safety_level)).all()
    return ok({"cards": {"users": db.scalar(select(func.count()).select_from(User)), "consultations": db.scalar(select(func.count()).select_from(Consultation)), "knowledge": db.scalar(select(func.count()).select_from(KnowledgeItem)), "pending_reviews": db.scalar(select(func.count()).select_from(ReviewTask).where(ReviewTask.status == 0)), "pending_city_templates": db.scalar(select(func.count()).select_from(TownCityTemplate).where(TownCityTemplate.status == 1)), "pending_city_facts": db.scalar(select(func.count()).select_from(TownCityFact).where(TownCityFact.status == 0)), "pending_city_assets": db.scalar(select(func.count()).select_from(TownCityAsset).where(TownCityAsset.asset_status == 1)), "pending_food_memories": db.scalar(select(func.count()).select_from(TownFoodMemory).where(TownFoodMemory.status == 1))}, "trend": [{"date": d, "value": trend_map[d]} for d in sorted(trend_map)], "knowledge_types": [{"name": x[0], "value": x[1]} for x in db.execute(select(KnowledgeItem.item_type, func.count()).group_by(KnowledgeItem.item_type)).all()], "risk_levels": [{"name": x[0], "value": x[1]} for x in risk_rows]})

@router.get("/users")
def users(page: int = 1, page_size: int = 10, keyword: str = "", db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    q = select(User)
    if keyword: q = q.where(User.username.contains(keyword))
    total = db.scalar(select(func.count()).select_from(q.subquery())); rows = db.scalars(q.offset((page-1)*page_size).limit(page_size)).all()
    return ok({"total": total, "items": [{"id": x.id, "username": x.username, "real_name": x.real_name, "role": x.role, "status": x.status} for x in rows], "page": page, "page_size": page_size})

@router.post("/users")
def create_user(body: UserCreate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    if db.scalar(select(User).where(User.username == body.username)): raise HTTPException(409, "用户名已存在")
    user = User(username=body.username, password_hash=hash_password(body.password), real_name=body.real_name, role=body.role, phone=body.phone)
    db.add(user); db.commit(); db.refresh(user); return ok({"id": user.id})

@router.put("/users/{user_id}")
def update_user(user_id: int, body: UserUpdate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if not user: raise HTTPException(404, "用户不存在")
    if user.id == admin.id and body.status == 0: raise HTTPException(409, "不能禁用当前管理员")
    for key, value in body.model_dump().items(): setattr(user, key, value)
    db.commit(); return ok({"id": user.id})

@router.delete("/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if not user: raise HTTPException(404, "用户不存在")
    if user.id == admin.id: raise HTTPException(409, "不能删除当前管理员")
    user.status = 0; db.commit(); return ok({"id": user.id, "status": 0}, "用户已停用")
