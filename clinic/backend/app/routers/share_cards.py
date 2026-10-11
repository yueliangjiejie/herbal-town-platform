"""可撤回的公开家乡名片；城市和药膳内容在每次读取时重新过审核门禁。"""

from __future__ import annotations

from datetime import datetime
from html import escape
import json
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models import TownCityAsset, TownFoodMemory, TownShareCard, User
from app.schemas import ok
from app.services.city_assets import asset_payload

router = APIRouter(tags=["家乡像素名片"])
SITE = "https://healgardens.com"


class ShareCardCreate(BaseModel):
    city_id: str
    memory_id: int | None = None
    share_consent: bool


def _approved_content(db: Session, city_id: str, memory_id: int | None, owner_id: int | None = None) -> dict:
    city = db.scalar(select(TownCityAsset).where(TownCityAsset.city_id == city_id))
    if not city:
        raise HTTPException(404, "城市素材尚未开放")
    asset = asset_payload(city, include_grid=False)
    map_image = asset["map_image"]
    if (not asset["public_ready"] or not map_image.startswith(("/town/assets/", "/uploads/"))
            or ".." in map_image or "\\" in map_image):
        raise HTTPException(404, "城市素材尚未通过公开审核")
    result = {"city_id": city.city_id, "hometown": city.hometown, "province": city.province,
              "description": city.description, "map_image": asset["map_image"], "memory": None}
    if memory_id is not None:
        memory = db.get(TownFoodMemory, memory_id)
        if not memory or memory.status != 2 or not memory.share_consent or memory.hometown != city.hometown:
            raise HTTPException(404, "药膳记录尚未通过公开审核或已撤回")
        if owner_id is not None and memory.user_id != owner_id:
            raise HTTPException(403, "只能分享自己的药膳记录")
        try:
            photos = json.loads(memory.photo_paths_json or "[]")
        except json.JSONDecodeError:
            photos = []
        photo = next((path for path in photos if isinstance(path, str) and path.startswith("/uploads/")
                      and ".." not in path and "\\" not in path), None)
        result["memory"] = {"title": memory.title, "story": memory.story[:600], "photo": photo}
    return result


def _public_card(db: Session, slug: str) -> dict:
    card = db.scalar(select(TownShareCard).where(TownShareCard.slug == slug))
    if not card or card.revoked_at:
        raise HTTPException(404, "名片不存在或已撤回")
    content = _approved_content(db, card.city_id, card.memory_id, card.user_id)
    return {"slug": card.slug, "url": f"{SITE}/town/card/{card.slug}/", **content}


@router.post("/api/town/share-cards")
def create_share_card(body: ShareCardCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if body.share_consent is not True:
        raise HTTPException(422, "请先明确同意公开分享")
    city_id = body.city_id.strip().lower()
    if not city_id:
        raise HTTPException(422, "请选择已审核城市")
    _approved_content(db, city_id, body.memory_id, user.id)
    card = TownShareCard(slug=secrets.token_urlsafe(18), user_id=user.id, city_id=city_id, memory_id=body.memory_id)
    db.add(card)
    db.commit()
    return ok(_public_card(db, card.slug), msg="公开名片已创建，可随时撤回")


@router.get("/api/town/share-cards")
def my_share_cards(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    cards = db.scalars(select(TownShareCard).where(TownShareCard.user_id == user.id).order_by(TownShareCard.id.desc())).all()
    items = []
    for card in cards:
        available = not card.revoked_at
        if available:
            try:
                _approved_content(db, card.city_id, card.memory_id, card.user_id)
            except HTTPException:
                available = False
        items.append({"slug": card.slug, "url": f"{SITE}/town/card/{card.slug}/",
                      "city_id": card.city_id, "memory_id": card.memory_id,
                      "revoked": bool(card.revoked_at), "available": available})
    return ok({"items": items})


@router.get("/api/town/share-cards/{slug}")
def public_share_card(slug: str, response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return ok(_public_card(db, slug))


@router.delete("/api/town/share-cards/{slug}")
def revoke_share_card(slug: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    card = db.scalar(select(TownShareCard).where(TownShareCard.slug == slug, TownShareCard.user_id == user.id))
    if not card:
        raise HTTPException(404, "名片不存在")
    if not card.revoked_at:
        card.revoked_at = datetime.utcnow()
        db.commit()
    return ok({"revoked": True}, msg="名片已撤回")


@router.get("/town/card/{slug}/", response_class=HTMLResponse, include_in_schema=False)
@router.get("/town/card/{slug}", response_class=HTMLResponse, include_in_schema=False)
def share_card_page(slug: str, db: Session = Depends(get_db)):
    card = _public_card(db, slug)
    title = f"{card['hometown']} · 家乡像素名片"
    description = f"{card['hometown']}本草文化学习地图。"
    if card["memory"]:
        description += f" 家乡药膳记忆：{card['memory']['title']}。"
    cover = SITE + card["map_image"]
    memory = card["memory"]
    memory_html = (f"<h2>{escape(memory['title'])}</h2><p>{escape(memory['story'])}</p>"
                   + (f"<img src=\"{escape(memory['photo'], quote=True)}\" alt=\"已审核药膳记录照片\" loading=\"lazy\">" if memory["photo"] else "")) if memory else ""
    html = f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)}</title><meta name="description" content="{escape(description, quote=True)}">
<meta property="og:type" content="website"><meta property="og:title" content="{escape(title, quote=True)}"><meta property="og:description" content="{escape(description, quote=True)}">
<meta property="og:url" content="{escape(card['url'], quote=True)}"><meta property="og:image" content="{escape(cover, quote=True)}">
<meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="{escape(card['url'], quote=True)}">
<style>body{{margin:0;background:#163d35;color:#fff5d9;font:16px/1.65 system-ui,sans-serif}}main{{max-width:720px;margin:auto;padding:24px}}img{{width:100%;height:auto;border-radius:12px}}a{{color:#ffdb8d}}small{{color:#dbdacb}}</style></head>
<body><main><a href="/town/">← 返回药膳小镇</a><h1>{escape(title)}</h1><p>{escape(description)}</p><img src="{escape(card['map_image'], quote=True)}" alt="{escape(card['hometown'], quote=True)}已审核城市地图" loading="eager"><section>{memory_html}</section>
<small>仅供地方饮食文化学习，不构成诊断、处方或个体化用药建议。</small></main></body></html>"""
    return HTMLResponse(html, headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex, noarchive"})
