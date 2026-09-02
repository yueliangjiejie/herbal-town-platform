import os
import secrets

from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.core.config import settings
from app.models import GraphRelation, KnowledgeItem, User
from app.services.graph_catalog import sync_catalog
from app.services.formulas import sync_formulas
from app.services.city_assets import seed_city_assets
from app.services.town_scene_contents import seed_town_scene_contents
from app.services.food_medicinal_catalog import sync_food_medicinal_catalog

USERS = [("admin", "系统管理员", "admin"), ("doctor", "李老中医", "doctor"), ("operator", "知识运营员", "operator"), ("user", "体验用户", "user")]
KNOWLEDGE = [
    ("经方", "桂枝汤", "太阳中风方证学习入口", "以恶风、汗出、脉浮缓等线索辨析，需核对原文与反证。", "《伤寒论》相关条文"),
    ("经方", "麻黄汤", "太阳伤寒方证学习入口", "以恶寒、无汗、身痛等线索辨析，不提供个人剂量。", "《伤寒论》相关条文"),
    ("条文", "太阳之为病", "六经辨证基础条文", "脉浮，头项强痛而恶寒。", "《伤寒论》"),
    ("药材", "桂枝", "辛甘温，归心肺膀胱经", "知识学习：发汗解肌、温通经脉等传统记载。", "《神农本草经》与课程整理"),
    ("药材", "甘草", "甘平，配伍中常见", "需注意与甘遂、大戟、海藻、芫花等传统禁忌。", "中药配伍禁忌资料"),
    ("穴位", "足三里", "足阳明胃经合穴", "定位与主治仅供课程学习，实操需专业人员指导。", "针灸课程整理"),
    ("配穴", "足三里配中脨", "脾胃相关学习组合", "配穴思路仅用于理论学习，不提供进针深度或操作指令。", "针灸课程整理"),
    ("28脉", "浮脉", "轻取即得，重按稍减", "需结合寸关尺、有力无力及兼脉综合辨别。", "脉学知识库"),
    ("28脉", "沉脉", "轻取不应，重按始得", "自测描述容易受按压力度影响，需医师复核。", "脉学知识库"),
    ("黄帝内经", "阴阳应象大论", "阴阳理论学习入口", "用于理解阴阳对待、消长与转化的理论框架。", "《黄帝内经·素问》"),
]

def _seed_password() -> str:
    configured = os.getenv("SEED_DEFAULT_PASSWORD", "").strip()
    if configured:
        if settings.environment == "production" and len(configured) < 16:
            raise RuntimeError("生产环境的 SEED_DEFAULT_PASSWORD 至少需要 16 个字符。")
        return configured
    if settings.environment == "production":
        raise RuntimeError("生产环境首次初始化必须设置 SEED_DEFAULT_PASSWORD；不会使用内置默认密码。")
    return secrets.token_urlsafe(24)


def seed():
    db = SessionLocal()
    try:
        if not db.scalar(select(User.id).limit(1)):
            seed_password = _seed_password()
            for username, name, role in USERS: db.add(User(username=username, real_name=name, role=role, password_hash=hash_password(seed_password)))
            db.flush()
        if not db.scalar(select(KnowledgeItem.id).limit(1)):
            for row in KNOWLEDGE: db.add(KnowledgeItem(item_type=row[0], title=row[1], summary=row[2], content=row[3], source=row[4], status=2, created_by=1))
            db.flush()
        if not db.scalar(select(GraphRelation.id).limit(1)):
            for source_id, target_id, relation, evidence in [(1,3,"条文依据","《伤寒论》"),(1,4,"组成","方剂知识库"),(2,3,"六经关联","《伤寒论》"),(6,7,"配穴关联","针灸课程")]:
                db.add(GraphRelation(source_item_id=source_id, target_item_id=target_id, relation_type=relation, evidence_source=evidence))
        sync_catalog(db)
        sync_food_medicinal_catalog(db)
        sync_formulas(db)
        seed_city_assets(db)
        seed_town_scene_contents(db)
        db.commit()
    finally:
        db.close()
