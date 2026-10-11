from __future__ import annotations
from datetime import datetime
from typing import Optional
from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    real_name: Mapped[str] = mapped_column(String(64))
    role: Mapped[str] = mapped_column(String(32), default="user")
    phone: Mapped[str] = mapped_column(String(32), default="")
    avatar: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Consultation(Base):
    __tablename__ = "consultations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    chief_complaint: Mapped[str] = mapped_column(String(500))
    status: Mapped[int] = mapped_column(Integer, default=0)
    current_stage: Mapped[str] = mapped_column(String(32), default="initial")
    safety_level: Mapped[str] = mapped_column(String(16), default="low")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ConsultationMessage(Base):
    __tablename__ = "consultation_messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    consultation_id: Mapped[int] = mapped_column(ForeignKey("consultations.id"), index=True)
    sender: Mapped[str] = mapped_column(String(16))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class DifferentiationReport(Base):
    __tablename__ = "differentiation_reports"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    consultation_id: Mapped[int] = mapped_column(ForeignKey("consultations.id"), unique=True)
    syndrome: Mapped[str] = mapped_column(String(255))
    evidence: Mapped[str] = mapped_column(Text)
    counterevidence: Mapped[str] = mapped_column(Text, default="")
    safety_notice: Mapped[str] = mapped_column(Text)
    review_status: Mapped[int] = mapped_column(Integer, default=0)
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class KnowledgeItem(Base):
    __tablename__ = "knowledge_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_type: Mapped[str] = mapped_column(String(32), index=True)
    title: Mapped[str] = mapped_column(String(255), index=True)
    summary: Mapped[str] = mapped_column(Text)
    content: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(255))
    status: Mapped[int] = mapped_column(Integer, default=2)
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class FoodMedicinalReview(Base):
    """食药物质目录的人工核验记录，不直接公开或同步 NPC。"""
    __tablename__ = "food_medicinal_reviews"
    __table_args__ = (UniqueConstraint("catalog_item_id", name="uq_food_medicinal_review_item"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    catalog_item_id: Mapped[str] = mapped_column(String(128), index=True)
    decision: Mapped[str] = mapped_column(String(24), default="in_review")
    official_title: Mapped[str] = mapped_column(String(255), default="")
    official_entry_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    official_url: Mapped[str] = mapped_column(String(1000), default="")
    pharmacopoeia_version: Mapped[str] = mapped_column(String(255), default="")
    origin: Mapped[str] = mapped_column(Text, default="")
    medicinal_part: Mapped[str] = mapped_column(Text, default="")
    material_form: Mapped[str] = mapped_column(Text, default="")
    food_scope_confirmation: Mapped[str] = mapped_column(Text, default="")
    review_comment: Mapped[str] = mapped_column(Text, default="")
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class TownBuiltinKnowledgeReview(Base):
    """五张内置学习卡的不可变版本化人工审核记录。"""
    __tablename__ = "town_builtin_knowledge_reviews"
    __table_args__ = (UniqueConstraint("knowledge_id", "review_version", name="uq_town_builtin_review_version"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    knowledge_id: Mapped[str] = mapped_column(String(128), index=True)
    review_version: Mapped[int] = mapped_column(Integer)
    candidate_version: Mapped[int] = mapped_column(Integer)
    decision: Mapped[str] = mapped_column(String(24))
    candidate_sha256: Mapped[str] = mapped_column(String(64))
    confirmed_claim_ids: Mapped[str] = mapped_column(Text, default="[]")
    candidate_snapshot: Mapped[str] = mapped_column(Text)
    review_comment: Mapped[str] = mapped_column(Text, default="")
    reviewer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    reviewed_by: Mapped[str] = mapped_column(String(64))
    reviewer_role: Mapped[str] = mapped_column(String(32))
    reviewed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ReviewTask(Base):
    __tablename__ = "review_tasks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    resource_type: Mapped[str] = mapped_column(String(32))
    resource_id: Mapped[int] = mapped_column(BigInteger)
    submitter_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    status: Mapped[int] = mapped_column(Integer, default=0)
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class CompatibilityRule(Base):
    __tablename__ = "compatibility_rules"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    rule_code: Mapped[str] = mapped_column(String(64), unique=True)
    rule_type: Mapped[str] = mapped_column(String(32))
    subject_a: Mapped[str] = mapped_column(String(64))
    subject_b: Mapped[str] = mapped_column(String(64), default="")
    severity: Mapped[str] = mapped_column(String(16))
    message: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(255))
    status: Mapped[int] = mapped_column(Integer, default=1)

class GraphRelation(Base):
    __tablename__ = "graph_relations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_item_id: Mapped[int] = mapped_column(ForeignKey("knowledge_items.id"), index=True)
    target_item_id: Mapped[int] = mapped_column(ForeignKey("knowledge_items.id"), index=True)
    relation_type: Mapped[str] = mapped_column(String(64))
    evidence_source: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[int] = mapped_column(Integer, default=1)

class Herb(Base):
    __tablename__ = "herbs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    nature: Mapped[str] = mapped_column(String(32), default="")
    flavor: Mapped[str] = mapped_column(String(64), default="")
    meridians_json: Mapped[str] = mapped_column(Text, default="[]")
    functions_json: Mapped[str] = mapped_column(Text, default="[]")
    toxicity: Mapped[int] = mapped_column(Integer, default=0)
    source: Mapped[str] = mapped_column(String(255), default="传统中药学知识整理")

class Formula(Base):
    __tablename__ = "formulas"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    indications_json: Mapped[str] = mapped_column(Text, default="[]")
    syndromes_json: Mapped[str] = mapped_column(Text, default="[]")
    source: Mapped[str] = mapped_column(String(255), default="《伤寒论》")

class FormulaHerb(Base):
    __tablename__ = "formula_herbs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    formula_id: Mapped[int] = mapped_column(ForeignKey("formulas.id"), index=True)
    herb_id: Mapped[int] = mapped_column(ForeignKey("herbs.id"), index=True)
    dose: Mapped[str] = mapped_column(String(64), default="")
    role: Mapped[str] = mapped_column(String(32), default="待补录")
    source: Mapped[str] = mapped_column(String(255), default="经方组成知识整理")

class TownEntryTicket(Base):
    """一次性小镇 -> 经方医馆入口票据，只保存摘要，不保存健康资料。"""
    __tablename__ = "town_entry_tickets"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    scene_id: Mapped[str] = mapped_column(String(64), default="clinic")
    source: Mapped[str] = mapped_column(String(64), default="herbal-town")
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class TownEntryTicketEvent(Base):
    """入口票据安全事件；仅记录摘要和结果，不保存原始票据或健康资料。"""
    __tablename__ = "town_entry_ticket_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticket_id: Mapped[Optional[int]] = mapped_column(ForeignKey("town_entry_tickets.id"), nullable=True, index=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    token_hash: Mapped[str] = mapped_column(String(128), index=True)
    event_type: Mapped[str] = mapped_column(String(32), index=True)
    scene_id: Mapped[str] = mapped_column(String(64), default="clinic")
    detail: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

class TownTaskProgress(Base):
    __tablename__ = "town_task_progress"
    __table_args__ = (UniqueConstraint("user_id", "task_id", name="uq_town_task_user"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    task_id: Mapped[str] = mapped_column(String(64), index=True)
    progress: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownSceneContent(Base):
    """城市采集点公开内容；按城市、区域和采集点序号持久化。"""
    __tablename__ = "town_scene_contents"
    __table_args__ = (UniqueConstraint("city_id", "zone_id", "scene_index", name="uq_town_scene_content"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    city_id: Mapped[str] = mapped_column(String(64), index=True)
    zone_id: Mapped[str] = mapped_column(String(64), index=True)
    scene_index: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(160))
    summary: Mapped[str] = mapped_column(Text)
    dish_title: Mapped[str] = mapped_column(String(160), default="")
    ingredients_json: Mapped[str] = mapped_column(Text, default="[]")
    preparation: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(Text, default="")
    safety_notice: Mapped[str] = mapped_column(Text, default="文化学习与饮食记录，不构成医疗建议")
    art: Mapped[str] = mapped_column(String(16), default="🍲")
    clinic_entry: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[int] = mapped_column(Integer, default=2, index=True)
    updated_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownLearningRecord(Base):
    """NPC 学习足迹，只记录已审核知识卡，不保存用户原始问题或健康资料。"""
    __tablename__ = "town_learning_records"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    city_id: Mapped[str] = mapped_column(String(64), default="nanning", index=True)
    npc_name: Mapped[str] = mapped_column(String(64))
    knowledge_titles_json: Mapped[str] = mapped_column(Text, default="[]")
    sources_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

class KnowledgeOutputCandidate(Base):
    """NPC 基于已审核知识整理的学习成果；先保存为草稿，不直接公开。"""
    __tablename__ = "knowledge_output_candidates"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    city_id: Mapped[str] = mapped_column(String(64), default="nanning", index=True)
    npc_name: Mapped[str] = mapped_column(String(64))
    title: Mapped[str] = mapped_column(String(255))
    output_text: Mapped[str] = mapped_column(Text)
    source_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    source_titles_json: Mapped[str] = mapped_column(Text, default="[]")
    knowledge_versions_json: Mapped[str] = mapped_column(Text, default="[]")
    status: Mapped[int] = mapped_column(Integer, default=0, index=True)  # 0 草稿, 1 待审核, 2 已通过, 3 驳回
    safety_notice: Mapped[str] = mapped_column(Text, default="文化学习与饮食记录，不构成医疗建议")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

class TownCityProfile(Base):
    """用户自定义家乡像素名片，只保存城市内容，不保存健康资料。"""
    __tablename__ = "town_city_profiles"
    __table_args__ = (UniqueConstraint("user_id", name="uq_town_city_profile_user"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hometown: Mapped[str] = mapped_column(String(64))
    province: Mapped[str] = mapped_column(String(64), default="")
    style: Mapped[str] = mapped_column(String(32), default="water-town")
    landmarks_json: Mapped[str] = mapped_column(Text, default="[]")
    generated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownCityTemplate(Base):
    """可被小镇共享的城市模板；发布前必须完成事实来源核对。"""
    __tablename__ = "town_city_templates"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hometown: Mapped[str] = mapped_column(String(64))
    province: Mapped[str] = mapped_column(String(64), default="")
    style: Mapped[str] = mapped_column(String(32), default="water-town")
    summary: Mapped[str] = mapped_column(Text, default="")
    landmarks_json: Mapped[str] = mapped_column(Text, default="[]")
    status: Mapped[int] = mapped_column(Integer, default=0, index=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    review_comment: Mapped[str] = mapped_column(Text, default="")
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownCityFact(Base):
    """城市地标/方位/文案的事实证据，逐条核验后才能发布模板。"""
    __tablename__ = "town_city_facts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    template_id: Mapped[int] = mapped_column(ForeignKey("town_city_templates.id"), index=True)
    fact_type: Mapped[str] = mapped_column(String(32), default="landmark")
    statement: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(String(1000))
    source_title: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[int] = mapped_column(Integer, default=0, index=True)
    verifier_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    verification_note: Mapped[str] = mapped_column(Text, default="")
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownCityAsset(Base):
    """城市地图资产包；导入与审核状态和城市事实模板分开管理。"""
    __tablename__ = "town_city_assets"
    __table_args__ = (UniqueConstraint("city_id", name="uq_town_city_asset_city"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    city_id: Mapped[str] = mapped_column(String(64), index=True)
    hometown: Mapped[str] = mapped_column(String(64))
    province: Mapped[str] = mapped_column(String(64), default="")
    name_en: Mapped[str] = mapped_column(String(64), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    source_map_image: Mapped[str] = mapped_column(String(255), default="")
    map_image: Mapped[str] = mapped_column(String(255), default="")
    width: Mapped[int] = mapped_column(Integer, default=0)
    height: Mapped[int] = mapped_column(Integer, default=0)
    tile_dim: Mapped[int] = mapped_column(Integer, default=0)
    tiles_w: Mapped[int] = mapped_column(Integer, default=0)
    tiles_h: Mapped[int] = mapped_column(Integer, default=0)
    walkable_json: Mapped[str] = mapped_column(Text, default="[]")
    features_json: Mapped[str] = mapped_column(Text, default="[]")
    npc_spawns_json: Mapped[str] = mapped_column(Text, default="[]")
    source_refs_json: Mapped[str] = mapped_column(Text, default="[]")
    asset_checksum: Mapped[str] = mapped_column(String(128), default="")
    asset_status: Mapped[int] = mapped_column(Integer, default=0, index=True)
    rights_status: Mapped[str] = mapped_column(String(32), default="unknown")
    watermark_status: Mapped[str] = mapped_column(String(32), default="unknown")
    fact_check_status: Mapped[str] = mapped_column(String(32), default="pending")
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    review_comment: Mapped[str] = mapped_column(Text, default="")
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownFoodMemory(Base):
    """用户提交的家乡药膳记录；公开前必须经过人工审核。"""
    __tablename__ = "town_food_memories"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hometown: Mapped[str] = mapped_column(String(64))
    province: Mapped[str] = mapped_column(String(64), default="")
    title: Mapped[str] = mapped_column(String(120))
    story: Mapped[str] = mapped_column(Text, default="")
    ingredients_json: Mapped[str] = mapped_column(Text, default="[]")
    steps: Mapped[str] = mapped_column(Text, default="")
    season_term: Mapped[str] = mapped_column(String(32), default="")
    photo_paths_json: Mapped[str] = mapped_column(Text, default="[]")
    source_note: Mapped[str] = mapped_column(Text, default="")
    share_consent: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[int] = mapped_column(Integer, default=0, index=True)
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    review_comment: Mapped[str] = mapped_column(Text, default="")
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownShareCard(Base):
    """用户明确公开的家乡名片；读取时仍需重新检查所引用内容。"""
    __tablename__ = "town_share_cards"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    city_id: Mapped[str] = mapped_column(String(64), index=True)
    memory_id: Mapped[Optional[int]] = mapped_column(ForeignKey("town_food_memories.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

class TownSeasonalChallengeIntent(Base):
    """季节主题挑战付费意向；不代表订单，不保存健康资料。"""
    __tablename__ = "town_seasonal_challenge_intents"
    __table_args__ = (UniqueConstraint("user_id", "challenge_id", name="uq_town_seasonal_challenge_user"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    challenge_id: Mapped[str] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(String(120))
    price_cents: Mapped[int] = mapped_column(Integer, default=3900)
    consent_version: Mapped[str] = mapped_column(String(32), default="intent-v1")
    contact: Mapped[str] = mapped_column(String(120), default="")
    contact_consent_version: Mapped[str] = mapped_column(String(32), default="contact-v1")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownModelCredential(Base):
    """管理员配置的全站 NPC 模型凭证；只保存 AES-GCM 密文和展示用末四位。"""
    __tablename__ = "town_model_credentials"
    __table_args__ = (UniqueConstraint("provider", name="uq_town_model_credential_provider"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider: Mapped[str] = mapped_column(String(64), index=True)
    model: Mapped[str] = mapped_column(String(128))
    secret_ciphertext: Mapped[str] = mapped_column(Text)
    secret_nonce: Mapped[str] = mapped_column(String(64))
    secret_last_four: Mapped[str] = mapped_column(String(4))
    base_url: Mapped[str | None] = mapped_column(String(256), nullable=True)
    is_active: Mapped[int] = mapped_column(Integer, default=0, index=True)
    validation_status: Mapped[str] = mapped_column(String(24), default="validated")
    validated_at: Mapped[datetime] = mapped_column(DateTime)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    updated_by: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TownModelCredentialAudit(Base):
    """模型凭证审计只记录动作与结果，不记录密钥、请求体或供应商响应正文。"""
    __tablename__ = "town_model_credential_audits"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    action: Mapped[str] = mapped_column(String(32), index=True)
    provider: Mapped[str] = mapped_column(String(64), index=True)
    model: Mapped[str] = mapped_column(String(128), default="")
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    result: Mapped[str] = mapped_column(String(24))
    detail: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

class TongueReport(Base):
    __tablename__ = "tongue_reports"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    consultation_id: Mapped[Optional[int]] = mapped_column(ForeignKey("consultations.id"), nullable=True)
    image_path: Mapped[str] = mapped_column(String(255), default="")
    quality_json: Mapped[str] = mapped_column(Text, default="{}")
    observations_json: Mapped[str] = mapped_column(Text, default="{}")
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    review_status: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
