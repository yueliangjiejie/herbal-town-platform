from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_roles
from app.models import TownSceneContent, User
from app.schemas import ok
from app.services.town_scene_contents import scene_content_payload

router = APIRouter(prefix="/api/town/content", tags=["本草药膳小镇内容"])
# 城市整包通过人工审核并发布地图后，才把其 ID 加入公开名单。
# 单点审核通过不等于整座城市可公开；南宁是已上线的既有城市。
PUBLIC_CONTENT_CITY_IDS = frozenset({"nanning"})


class SceneContentUpdate(BaseModel):
    summary: str = Field(min_length=1, max_length=2000)
    dish_title: str = Field(min_length=1, max_length=160)
    ingredients: list[str] = Field(max_length=30)
    preparation: str = Field(max_length=2000)
    source: str = Field(min_length=1, max_length=1000)
    safety_notice: str = Field(min_length=1, max_length=1000)
    art: str = Field(default="🍲", max_length=16)


class SceneContentReview(BaseModel):
    decision: str = Field(pattern="^(approve|reject)$")


@router.get("/{city_id}")
def public_city_content(city_id: str, db: Session = Depends(get_db)):
    city_id = city_id.strip().lower()
    if city_id not in PUBLIC_CONTENT_CITY_IDS:
        return ok({"city_id": city_id, "items": [], "total": 0})
    rows = db.scalars(select(TownSceneContent).where(
        TownSceneContent.city_id == city_id, TownSceneContent.status == 2,
    ).order_by(TownSceneContent.zone_id, TownSceneContent.scene_index)).all()
    return ok({"city_id": city_id, "items": [scene_content_payload(row) for row in rows], "total": len(rows)})


@router.put("/{city_id}/{zone_id}/{scene_index}")
def update_city_content(city_id: str, zone_id: str, scene_index: int, body: SceneContentUpdate,
                        db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "operator"))):
    item = db.scalar(select(TownSceneContent).where(
        TownSceneContent.city_id == city_id.strip().lower(), TownSceneContent.zone_id == zone_id,
        TownSceneContent.scene_index == scene_index,
    ))
    if not item:
        raise HTTPException(404, "采集点内容不存在")
    item.summary = body.summary.strip()
    item.dish_title = body.dish_title.strip()
    item.ingredients_json = json.dumps([value.strip() for value in body.ingredients if value.strip()], ensure_ascii=False)
    item.preparation = body.preparation.strip()
    item.source = body.source.strip()
    item.safety_notice = body.safety_notice.strip()
    item.art = body.art.strip() or "🍲"
    item.updated_by = user.id
    item.status = 0
    db.commit()
    db.refresh(item)
    return ok(scene_content_payload(item), msg="采集点内容已保存为草稿，审核后才会重新公开")


@router.post("/{city_id}/{zone_id}/{scene_index}/review")
def review_city_content(city_id: str, zone_id: str, scene_index: int, body: SceneContentReview,
                        db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "doctor"))):
    item = db.scalar(select(TownSceneContent).where(
        TownSceneContent.city_id == city_id.strip().lower(), TownSceneContent.zone_id == zone_id,
        TownSceneContent.scene_index == scene_index,
    ))
    if not item:
        raise HTTPException(404, "采集点内容不存在")
    item.status = 2 if body.decision == "approve" else 3
    item.updated_by = user.id
    db.commit()
    db.refresh(item)
    return ok(scene_content_payload(item), msg="采集点内容审核结果已保存")
