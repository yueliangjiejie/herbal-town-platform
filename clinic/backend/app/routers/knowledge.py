from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user, get_db, require_roles
from app.models import KnowledgeItem, User
from app.schemas import KnowledgeCreate, ok

router = APIRouter(prefix="/api/knowledge", tags=["知识库"])

def data(x):
    return {"id": x.id, "item_type": x.item_type, "title": x.title, "summary": x.summary, "content": x.content, "source": x.source, "status": x.status, "version": x.version}

@router.get("")
def list_items(page: int = 1, page_size: int = Query(10, le=100), keyword: str = "", item_type: str = "", db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = select(KnowledgeItem)
    if user.role not in ("admin", "doctor", "operator"): q = q.where(KnowledgeItem.status == 2)
    if keyword: q = q.where(or_(KnowledgeItem.title.contains(keyword), KnowledgeItem.summary.contains(keyword), KnowledgeItem.content.contains(keyword)))
    if item_type: q = q.where(KnowledgeItem.item_type == item_type)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    items = db.scalars(q.order_by(KnowledgeItem.id.desc()).offset((page-1)*page_size).limit(page_size)).all()
    return ok({"total": total, "items": [data(x) for x in items], "page": page, "page_size": page_size})

@router.get("/search")
def search(q: str, item_type: str = "", db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = select(KnowledgeItem).where(KnowledgeItem.status == 2, or_(KnowledgeItem.title.contains(q), KnowledgeItem.summary.contains(q), KnowledgeItem.content.contains(q)))
    if item_type: stmt = stmt.where(KnowledgeItem.item_type == item_type)
    items = db.scalars(stmt.limit(20)).all()
    return ok({"query": q, "mode": "keyword-fallback", "items": [data(x) for x in items], "notice": "结果已区分来源，请优先核对原文证据。"})

@router.post("")
def create(body: KnowledgeCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("operator", "admin"))):
    item = KnowledgeItem(**body.model_dump(), status=0, created_by=user.id)
    db.add(item); db.commit(); db.refresh(item)
    return ok(data(item))

@router.put("/{item_id}")
def update(item_id: int, body: KnowledgeCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("operator", "admin"))):
    item = db.get(KnowledgeItem, item_id)
    if not item: raise HTTPException(404, "知识不存在")
    for key, value in body.model_dump().items(): setattr(item, key, value)
    item.version += 1; item.status = 0; db.commit()
    return ok(data(item))

@router.delete("/{item_id}")
def delete(item_id: int, db: Session = Depends(get_db), user: User = Depends(require_roles("operator", "admin"))):
    """下架知识：状态置为 3（已归档），保留行、版本与审计链，不物理删除。

    AGENTS.md 要求旧版本进入 archived、不物理删除；公开检索与 NPC 受控
    检索均只取 status==2，归档行自动从所有公开出口消失。
    """
    item = db.get(KnowledgeItem, item_id)
    if not item: raise HTTPException(404, "知识不存在")
    item.version += 1
    item.status = 3  # 3=已归档：不公开、不进 NPC 上下文，但保留完整记录可追溯
    db.commit()
    return ok({"id": item_id, "status": 3, "archived": True}, msg="知识已归档下架（保留版本记录），未物理删除")

