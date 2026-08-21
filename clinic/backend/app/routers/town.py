"""本草药膳小镇的地图、审核知识、学习任务与医馆入口网关。"""

from __future__ import annotations

from datetime import datetime, timedelta
import hashlib
import httpx
import json
from pathlib import Path
import secrets
from zoneinfo import ZoneInfo
from urllib.parse import urlencode, urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, get_db, require_roles
from app.models import KnowledgeItem, TownCityAsset, TownCityProfile, TownEntryTicket, TownEntryTicketEvent, TownTaskProgress, User
from app.schemas import TownCityAssetGovernanceUpdate, TownCityAssetReviewDecision, TownCityProfileUpsert, TownEntryTicketConsume, TownNpcChatRequest, TownTaskProgressUpdate, ok
from app.services.city_assets import ASSET_STATUS_LABEL, asset_payload
from app.services.citypack import validate_citypack, convert_legacy_asset, load_schema
from app.services.npc_guard import precheck_risk, check_scene_authority, format_response_with_sources, compose_grounded_output
from app.core.security import create_token

router = APIRouter(prefix="/api/town", tags=["本草药膳小镇"])

NPC_CHAT_SCENES = {
    "li-shizhen": "classic-school",
    "old-herbalist": "herb-garden",
    "seasonal-dietitian": "food-kitchen",
    "diet-kitchenkeeper": "food-kitchen",
    "clinic-guide": "classic-school",
    "safety-inspector": "herb-market",
}

NPC_CASUAL_FALLBACKS = {
    "li-shizhen": "欢迎来本草书院。你可以告诉我想认识哪味药材、哪张已审核知识卡，或者想先了解小镇怎么逛。",
    "old-herbalist": "欢迎来百草园。我们可以从药材名称、产地与炮制记录聊起；具体应用仍以已审核资料为准。",
    "seasonal-dietitian": "欢迎来四时食坊。你可以问我当前节气有哪些已审核学习任务，或从一种常见食材开始。",
    "diet-kitchenkeeper": "欢迎来药膳食坊。想先看看小镇收录了哪些地方药膳，还是了解投稿与审核流程？",
    "clinic-guide": "欢迎来到经方医馆入口。我可以介绍问诊、舌脉体质、知识图谱等功能，但不会在小镇里代替医师诊疗。",
    "safety-inspector": "你好，我负责资料来源、配伍规则和发布边界。你可以让我核对一条已审核规则，或了解为什么某些回答需要转到医馆。",
}


def _is_casual_npc_message(message: str) -> bool:
    normalized = message.lower().strip(" \t\r\n，,。.!！?？呀啊哦呢嘛～~")
    return normalized in {"你好", "您好", "嗨", "哈喽", "hello", "hi", "你是谁", "你能做什么", "谢谢", "多谢"}

SCENES = [
    {
        "id": "herb-garden",
        "name": "百草园",
        "subtitle": "识药 · 炮制 · 溯源",
        "description": "认识药材、产地、性味与炮制，先学来源，再谈应用。",
        "landmark": "百草门",
        "season": "春分至夏至",
        "map_position": {"x": 18, "y": 30},
        "accent": "sage",
        "knowledge_scopes": ["herb", "processing", "source"],
        "task_ids": ["herb-observation", "herb-source"],
    },
    {
        "id": "food-kitchen",
        "name": "药膳食坊",
        "subtitle": "节气 · 食材 · 烹饪",
        "description": "以节气和食材为主题的学习空间，不把食养宣传为治疗。",
        "landmark": "四时灶台",
        "season": "四时轮转",
        "map_position": {"x": 73, "y": 28},
        "accent": "clay",
        "knowledge_scopes": ["seasonal-food", "ingredient", "allergy-warning"],
        "task_ids": ["solar-term-card", "recipe-reading"],
    },
    {
        "id": "classic-school",
        "name": "本草书院",
        "subtitle": "本草 · 条文 · 医案",
        "description": "阅读本草、经方条文与医案，所有内容标注来源与审核状态。",
        "landmark": "古籍长廊",
        "season": "晨读时分",
        "map_position": {"x": 47, "y": 18},
        "accent": "ink",
        "knowledge_scopes": ["clause", "case", "classic"],
        "task_ids": ["classic-reading", "source-check"],
    },
    {
        "id": "clinic",
        "name": "经方医馆",
        "subtitle": "问诊 · 四诊 · 审核",
        "description": "进入结构化问诊与医生审核流程；小镇 NPC 不接收个人健康资料。",
        "landmark": "医馆正门",
        "season": "全年开放",
        "map_position": {"x": 50, "y": 72},
        "accent": "green",
        "knowledge_scopes": ["clinic-entry"],
        "task_ids": ["clinic-safety-tour"],
    },
    {
        "id": "herb-market",
        "name": "药材集市",
        "subtitle": "配伍 · 禁忌 · 运营",
        "description": "查看溯源、配伍规则与运营审核状态，风险内容只做提示不替代复核。",
        "landmark": "药材牌楼",
        "season": "逢集日",
        "map_position": {"x": 25, "y": 72},
        "accent": "gold",
        "knowledge_scopes": ["compatibility", "traceability", "review-status"],
        "task_ids": ["compatibility-basics"],
    },
]

APPROVED_KNOWLEDGE = [
    {
        "id": "herb-gui-zhi",
        "type": "herb",
        "title": "桂枝：来源与性味学习卡",
        "summary": "用于认识药材来源、性味与传统归经字段，不提供个人用量建议。",
        "source": "审核本草卡片 · v1",
        "scopes": ["herb", "classic"],
    },
    {
        "id": "herb-ginger-processing",
        "type": "processing",
        "title": "生姜炮制与储存要点",
        "summary": "围绕鉴别、储存、炮制差异建立学习提示，遇到来源不明应停止使用。",
        "source": "审核药材运营条目 · v1",
        "scopes": ["processing", "source"],
    },
    {
        "id": "seasonal-autumn",
        "type": "seasonal-food",
        "title": "立秋节气食养观察",
        "summary": "记录当季食材与饮食习惯，过敏、孕期、儿童及慢病情况请先咨询专业人员。",
        "source": "审核节气食养卡片 · v1",
        "scopes": ["seasonal-food", "ingredient", "allergy-warning"],
    },
    {
        "id": "compatibility-eighteen",
        "type": "compatibility",
        "title": "十八反：风险规则导览",
        "summary": "展示规则来源和复核入口，不自动判断处方，也不替代医师审核。",
        "source": "配伍安全规则库 · 已审核",
        "scopes": ["compatibility", "review-status"],
    },
    {
        "id": "classic-safety",
        "type": "classic",
        "title": "经方条文阅读方法",
        "summary": "先区分原文、注家与后世医案，再记录证据、反证与未覆盖维度。",
        "source": "经方学习导读 · 已审核",
        "scopes": ["classic", "clause", "case"],
    },
]

# 英文 TCM 科普卡：APPROVED_KNOWLEDGE 已审核知识卡的文化科普改编（base_id 指向原卡以继承证据链）。
# 仅用于海外访客的文化学习与 SEO 静态页生成，不含诊断、处方、剂量或疗效表述。
TCM_CARDS_EN = [
    {
        "id": "gui-zhi-cinnamon-twig",
        "base_id": "herb-gui-zhi",
        "type": "herb",
        "title": "Gui Zhi (Cinnamon Twig): Origin and Traditional Flavor Nature",
        "summary": "A cultural study card on Gui Zhi, the young cinnamon twig treasured in classical Chinese herbalism — where it comes from, how tradition records its flavor nature, and why learners begin with the source.",
        "sections": [
            {
                "heading": "From Tree to Herb",
                "body": "Gui Zhi (桂枝) is the dried young twig of the cassia tree (Cinnamomum cassia), a fragrant evergreen native to southern China. In the materia medica tradition that culminated in works such as the Bencao Gangmu (Compendium of Materia Medica), every herb is introduced through its origin, harvest season and traditional processing before anything else is discussed. Learning an herb the classical way therefore starts with the countryside it grows in, not with what it might be used for.",
            },
            {
                "heading": "Reading the Traditional Fields",
                "body": "Classical records describe Gui Zhi as pungent and sweet in flavor and warm in nature, and associate it with traditional channel categories. These fields are a literary system of description refined over centuries of scholarship. For a cultural learner, the exercise is learning to read such fields as the tradition's own vocabulary — as one would read a wine label or a historical gazetteer — rather than as instructions for use.",
            },
            {
                "heading": "A Gateway Herb for Learners",
                "body": "Gui Zhi appears in Gui Zhi Tang, a formula honored in teaching tradition as a founding composition of the Shang Han Lun (Treatise on Cold Damage). This makes the herb a common first stop in classical study. In our herbal town, visitors meet Gui Zhi through its source, processing and textual lineage, and any personal health question is directed to the classical-formula clinic rather than answered on the street.",
            },
        ],
        "source": "English adaptation of approved card “桂枝：来源与性味学习卡” · v1",
        "scopes": ["herb", "classic"],
    },
    {
        "id": "ginger-processing-craft",
        "base_id": "herb-ginger-processing",
        "type": "processing",
        "title": "Fresh Ginger in the Herbal Craft: Processing and Storage",
        "summary": "How traditional herb craft treats fresh ginger — the cultural logic of pao zhi processing, fresh versus dried forms, and the craft habit of stopping whenever an herb's origin is unclear.",
        "sections": [
            {
                "heading": "Why Processing Is a Craft",
                "body": "Pao zhi (炮制) is the traditional craft of preparing crude herbs — cleaning, slicing, drying, roasting or steaming — before they ever reach a formula or a kitchen. It is treated in Chinese herbal culture as a discipline of respect: the same plant can serve different roles depending on how it is prepared. Watching an old herbalist process ginger by hand is closer to watching a bookbinder than a factory line.",
            },
            {
                "heading": "Fresh, Dried, and In Between",
                "body": "Classical records distinguish fresh ginger, dried ginger and processed forms as distinct materials with distinct names and histories. The distinctions live in the texture, aroma and season of the material — knowledge kept by apprentices through years of handling. For learners, the point is not to memorize uses, but to notice that traditional herb culture classifies by preparation as carefully as by species.",
            },
            {
                "heading": "Storage Wisdom and a Safety Habit",
                "body": "The craft's storage rules are plain: keep materials dry, cool and ventilated, away from strong-smelling neighbors, and record when they arrived. And the first safety habit taught in the herb garden is the simplest one — if an herb's origin or identity is unclear, stop using it. Craft knowledge begins with knowing what you are holding.",
            },
        ],
        "source": "English adaptation of approved card “生姜炮制与储存要点” · v1",
        "scopes": ["processing", "source"],
    },
    {
        "id": "autumn-seasonal-eating",
        "base_id": "seasonal-autumn",
        "type": "seasonal",
        "title": "Start of Autumn: A Cultural Guide to Seasonal Eating",
        "summary": "Li Qiu (Start of Autumn) opens the harvest half of the traditional calendar. A cultural tour of how Chinese food culture reads autumn — pears, lily bulbs and white fungus at the market — with modern safety notes.",
        "sections": [
            {
                "heading": "A Calendar of Twenty-four Seasons",
                "body": "The traditional Chinese calendar divides the year into twenty-four solar terms, each with its own climate signal, agricultural task and table custom. Li Qiu (立秋, Start of Autumn) traditionally marks the turn toward harvest, even while the weather stays hot. Food culture treats the terms as a rhythm for the kitchen: what the markets bring, what families cook, what stories are told at the table.",
            },
            {
                "heading": "What Autumn Brings to the Table",
                "body": "With the turn of the season, markets fill with ingredients that Chinese cooking has long associated with autumn — crisp pears, lily bulbs, white fungus, lotus root and warming soups. These associations belong to food culture: seasonal cooking, family recipes and regional custom recorded and passed on for generations, in the spirit of the Bencao Gangmu's attention to food and herbs alike.",
            },
            {
                "heading": "Eating Well, Eating Safely",
                "body": "Seasonal food culture is enjoyed as culture first. For anyone with food allergies, for pregnant women, for young children and for people managing chronic conditions, dietary changes are worth discussing with a qualified professional. In the herbal town, seasonal observation is a learning activity — and the clinic, not the kitchen, is where personal health questions go.",
            },
        ],
        "source": "English adaptation of approved card “立秋节气食养观察” · v1",
        "scopes": ["seasonal-food", "ingredient", "allergy-warning"],
    },
    {
        "id": "eighteen-incompatibilities",
        "base_id": "compatibility-eighteen",
        "type": "compatibility",
        "title": "The Eighteen Incompatibilities: Reading a Classic Caution List",
        "summary": "One of the most famous mnemonics in Chinese herbal culture lists eighteen pairings that tradition treats with special caution. What the list is, where it comes from, and why it is read as a caution — never as a verdict.",
        "sections": [
            {
                "heading": "A Mnemonic Centuries Old",
                "body": "The “Eighteen Incompatibilities” (十八反) is a verse mnemonic transmitted alongside the classics, listing herb pairings that traditional teaching flagged for special care. Mnemonics like this were how pre-modern scholarship carried safety culture across generations of students — compact, memorable, and meant to be unpacked with a teacher.",
            },
            {
                "heading": "Caution, Not Verdict",
                "body": "The list's role in the living tradition is to slow people down, not to replace judgment. Historical commentaries debate its scope and exceptions; experienced practitioners treat it as a checkpoint that invites a second look. Any attempt to read it as a simple yes-no quiz flattens centuries of interpretation into a party trick.",
            },
            {
                "heading": "Why Humans Stay in the Loop",
                "body": "In our herb market scene, the incompatibility list is displayed the way a museum displays a warning bell: with its source, its history and its review status. No automatic judgment is made about any recipe or prescription. Pairing decisions belong to qualified practitioners in the classical-formula clinic, where review by a licensed doctor is part of the workflow.",
            },
        ],
        "source": "English adaptation of approved card “十八反：风险规则导览” · v1",
        "scopes": ["compatibility", "review-status"],
    },
    {
        "id": "reading-classic-formulas",
        "base_id": "classic-safety",
        "type": "classic",
        "title": "How to Read a Classic Formula Text: A Beginner's Method",
        "summary": "Classical formula texts layer original lines, later commentaries and case records into a single page. A beginner-friendly method for telling the three voices apart and keeping honest study notes.",
        "sections": [
            {
                "heading": "Three Voices in One Page",
                "body": "Open a classical formula book and you are usually hearing three voices at once: the original text, commentaries written centuries later, and case records collected by individual physicians. The first skill of classical study is learning to hear them separately — noticing where the original line ends and the gloss begins, the way a musician separates the score from the performance.",
            },
            {
                "heading": "Notes That Respect Evidence",
                "body": "The study method taught in the town's academy is deliberately plain: record what the text says, where it says it, which edition it comes from, what evidence supports a reading, and — just as important — what the text does not cover. Honest notes about the blank spaces are what keep classical study from drifting into folklore.",
            },
            {
                "heading": "From Reading to the Clinic Door",
                "body": "Reading culture and clinical practice are kept politely separate in the herbal town. Study groups, source-checking tasks and knowledge cards stay in the cultural learning spaces; anything involving a real person's health is walked to the classical-formula clinic, where structured intake and doctor review take over. The boundary is the town's quietest and most important feature.",
            },
        ],
        "source": "English adaptation of approved card “经方条文阅读方法” · v1",
        "scopes": ["classic", "clause", "case"],
    },
]

NPCS = [
    {"id": "li-shizhen", "name": "李时珍", "role": "本草整理者", "scene_id": "classic-school", "knowledge_scopes": ["herb", "classic"], "knowledge_ids": ["herb-gui-zhi", "classic-safety"]},
    {"id": "old-herbalist", "name": "老药工", "role": "炮制与鉴别者", "scene_id": "herb-garden", "knowledge_scopes": ["herb", "processing"], "knowledge_ids": ["herb-gui-zhi", "herb-ginger-processing"]},
    {"id": "seasonal-dietitian", "name": "节气食养师", "role": "食养教育者", "scene_id": "food-kitchen", "knowledge_scopes": ["seasonal-food", "ingredient"], "knowledge_ids": ["seasonal-autumn"]},
    {"id": "diet-kitchenkeeper", "name": "药膳掌柜", "role": "药膳与任务引导者", "scene_id": "food-kitchen", "knowledge_scopes": ["ingredient", "allergy-warning"], "knowledge_ids": ["seasonal-autumn"]},
    {"id": "clinic-guide", "name": "经方医馆先生", "role": "医馆入口引导者", "scene_id": "clinic", "knowledge_scopes": ["clinic-entry"], "knowledge_ids": []},
    {"id": "safety-inspector", "name": "安全巡检官", "role": "配伍风险提示者", "scene_id": "herb-market", "knowledge_scopes": ["compatibility", "review-status"], "knowledge_ids": ["compatibility-eighteen"]},
]

TASKS = [
    {"id": "herb-observation", "scene_id": "herb-garden", "kind": "herb", "title": "观察一味药材", "description": "阅读药材来源与性味学习卡。", "target": 1, "points": 10, "season": "四时"},
    {"id": "herb-source", "scene_id": "herb-garden", "kind": "source", "title": "核对药材来源", "description": "完成一次产地、炮制或储存字段核对。", "target": 1, "points": 15, "season": "四时"},
    {"id": "solar-term-card", "scene_id": "food-kitchen", "kind": "solar-term", "title": "完成节气签", "description": "记录当下节气与一项饮食观察。", "target": 1, "points": 10, "season": "当前节气"},
    {"id": "recipe-reading", "scene_id": "food-kitchen", "kind": "recipe", "title": "阅读药膳步骤", "description": "完成一道药膳的食材与安全提示阅读。", "target": 1, "points": 15, "season": "四时"},
    {"id": "food-memory-share", "scene_id": "food-kitchen", "kind": "memory", "title": "记录一道家乡药膳", "description": "填写家乡故事与做法，提交后等待运营审核。", "target": 1, "points": 20, "season": "四时"},
    {"id": "classic-reading", "scene_id": "classic-school", "kind": "classic", "title": "阅读一条经方资料", "description": "区分原文、注家与医案来源。", "target": 1, "points": 15, "season": "四时"},
    {"id": "source-check", "scene_id": "classic-school", "kind": "source", "title": "完成来源标注", "description": "为学习笔记补充出处与审核状态。", "target": 1, "points": 10, "season": "四时"},
    {"id": "clinic-safety-tour", "scene_id": "clinic", "kind": "clinic", "title": "完成医馆安全导览", "description": "了解一次性票据与健康资料隔离规则。", "target": 1, "points": 20, "season": "全年"},
    {"id": "compatibility-basics", "scene_id": "herb-market", "kind": "safety", "title": "认识一条配伍规则", "description": "阅读风险来源，并知道何时需要人工复核。", "target": 1, "points": 15, "season": "四时"},
]

GUANGXI_FOCUS_CITIES = [
    {"city_id": "nanning", "hometown": "南宁市", "province": "广西壮族自治区", "style": "water-town", "focus": "首府药膳与大健康内容枢纽", "status": "资料待运营补齐"},
    {"city_id": "fangchenggang", "hometown": "防城港市", "province": "广西壮族自治区", "style": "mountain", "focus": "沿海食材、边关与民族药膳", "status": "资料待运营补齐"},
    {"city_id": "guilin", "hometown": "桂林市", "province": "广西壮族自治区", "style": "ancient-city", "focus": "山水文旅与地方药膳故事", "status": "资料待运营补齐"},
    {"city_id": "yulin", "hometown": "玉林市", "province": "广西壮族自治区", "style": "plain", "focus": "中药材流通与药食同源产业", "status": "资料待运营补齐"},
]

SOLAR_TERMS_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "solar_terms_2026.json"
SOLAR_TERMS_FALLBACK = [(1, 5, "小寒"), (1, 20, "大寒"), (2, 4, "立春"), (2, 19, "雨水"), (3, 5, "惊蛰"), (3, 20, "春分"), (4, 4, "清明"), (4, 20, "谷雨"), (5, 5, "立夏"), (5, 21, "小满"), (6, 5, "芒种"), (6, 21, "夏至"), (7, 7, "小暑"), (7, 23, "大暑"), (8, 7, "立秋"), (8, 23, "处暑"), (9, 7, "白露"), (9, 23, "秋分"), (10, 8, "寒露"), (10, 23, "霜降"), (11, 7, "立冬"), (11, 22, "小雪"), (12, 7, "大雪"), (12, 22, "冬至")]


def _load_solar_terms(year: int) -> list[tuple[int, int, str]]:
    if year == 2026:
        try:
            payload = json.loads(SOLAR_TERMS_DATA_PATH.read_text(encoding="utf-8"))
            return [(item["month"], item["day"], item["name"]) for item in payload["terms"]]
        except (OSError, KeyError, TypeError, ValueError):
            pass
    return SOLAR_TERMS_FALLBACK


def _hash_ticket(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _record_ticket_event(db: Session, token_hash: str, event_type: str, ticket: TownEntryTicket | None = None, detail: str = "") -> None:
    db.add(TownEntryTicketEvent(
        ticket_id=ticket.id if ticket else None,
        user_id=ticket.user_id if ticket else None,
        token_hash=token_hash,
        event_type=event_type,
        scene_id=ticket.scene_id if ticket else "clinic",
        detail=detail[:255],
    ))


def _solar_term(now: datetime | None = None) -> str:
    current = (now or datetime.now(ZoneInfo("Asia/Shanghai"))).date()
    candidates = []
    for month, day, name in _load_solar_terms(current.year):
        date = current.replace(month=month, day=day)
        if date <= current:
            candidates.append((date, name))
    if candidates:
        return max(candidates, key=lambda item: item[0])[1]
    return "冬至"


def _progress_payload(db: Session, user: User):
    rows = db.scalars(select(TownTaskProgress).where(TownTaskProgress.user_id == user.id)).all()
    progress_by_task = {row.task_id: row for row in rows}
    items = []
    points = 0
    completed = 0
    for task in TASKS:
        row = progress_by_task.get(task["id"])
        value = min(row.progress if row else 0, task["target"])
        done = value >= task["target"]
        if done:
            completed += 1
            points += task["points"]
        items.append({**task, "progress": value, "completed": done, "completed_at": row.completed_at.isoformat() if row and row.completed_at else None})
    total = len(TASKS)
    return {"solar_term": _solar_term(), "completed_count": completed, "total_count": total, "percent": round(completed / total * 100) if total else 0, "points": points, "items": items}


@router.get("/map")
def town_map(user: User = Depends(get_current_user)):
    return ok({"scenes": SCENES, "npcs": NPCS, "notice": "地图中的 NPC 只讲已审核知识，不接收个人健康资料。"})


@router.get("/scenes")
def scenes(user: User = Depends(get_current_user)):
    return ok(SCENES)


@router.get("/npcs")
def npcs(user: User = Depends(get_current_user)):
    cards = {item["id"]: item for item in APPROVED_KNOWLEDGE}
    return ok([{**npc, "knowledge_cards": [cards[item_id] for item_id in npc["knowledge_ids"] if item_id in cards]} for npc in NPCS])


@router.get("/knowledge-context")
def knowledge_context(scene_id: str = Query(...), keyword: str = Query("", max_length=80), db: Session = Depends(get_db)):
    scene = next((item for item in SCENES if item["id"] == scene_id), None)
    if not scene:
        raise HTTPException(404, "小镇场景不存在")

    # 医馆场景不通过 NPC 检索
    auth = check_scene_authority(scene_id)
    if not auth["authorized"]:
        return ok({"scene": scene, "items": [], "sources": [], "notice": auth["reason"], "safety": "个人健康资料不会注入小镇 NPC 记忆。"})

    # 风险预检
    if keyword:
        risk = precheck_risk(keyword)
        if risk["has_risk"]:
            return ok({
                "scene": scene,
                "items": [],
                "sources": [],
                "risk": {"type": risk["risk_type"], "redirect": risk["redirect"]},
                "notice": risk["message"],
                "safety": "越界医疗问题被安全引导。",
            })

    scopes = set(scene["knowledge_scopes"])
    approved = [item for item in APPROVED_KNOWLEDGE if scopes.intersection(item["scopes"])]
    if keyword:
        keyword_pairs = {keyword[index:index + 2] for index in range(len(keyword) - 1)}
        approved = [
            item for item in approved
            if keyword in item["title"]
            or keyword in item["summary"]
            or any(pair in item["title"] for pair in keyword_pairs)
            or any(len(term) >= 2 and term in keyword for term in item["title"].replace("：", " ").replace(":", " ").split())
        ]
    query = select(KnowledgeItem).where(KnowledgeItem.status == 2, KnowledgeItem.item_type.in_(sorted(scopes)))
    if keyword:
        query = query.where(KnowledgeItem.title.contains(keyword) | KnowledgeItem.content.contains(keyword))
    items = db.scalars(query.order_by(KnowledgeItem.id.desc()).limit(20)).all()
    db_items = [{"id": str(item.id), "type": item.item_type, "title": item.title, "summary": item.summary, "source": item.source, "version": item.version, "review_status": "approved"} for item in items]
    all_items = approved + db_items

    # 格式化响应，附引用来源和安全声明
    response = format_response_with_sources(all_items, scene["name"])
    response["grounded_output"] = compose_grounded_output(all_items)
    return ok({"scene": scene, **response})


@router.post("/npc-chat")
def npc_chat(body: TownNpcChatRequest, db: Session = Depends(get_db)):
    """漫游记 NPC 问答：先做风险与已审核知识检索，再由 Convex 服务端模型按角色生成回答。"""
    message = body.message.strip()
    scene_id = NPC_CHAT_SCENES[body.npc_id]
    context = knowledge_context(scene_id=scene_id, keyword=message, db=db)["data"]
    if not context.get("items"):
        previous_user_message = next(
            (item.text.strip() for item in reversed(body.history) if item.role == "user" and item.text.strip()),
            "",
        )
        if previous_user_message:
            context = knowledge_context(scene_id=scene_id, keyword=previous_user_message[:80], db=db)["data"]
    if context.get("risk"):
        return ok({
            "reply": context["notice"], "sources": [], "model_generated": False,
            "degraded": False, "risk": context["risk"], "safety": context["safety"],
        })

    evidence = [{
        "title": str(item.get("title", "")), "summary": str(item.get("summary", "")),
        "source": str(item.get("source", "未标注来源")), "version": str(item.get("version", "未标注")),
    } for item in context.get("items", [])[:8]]
    knowledge_titles = [item["title"] for item in evidence]
    casual = _is_casual_npc_message(message)
    if not evidence and not casual:
        return ok({
            "reply": "我理解你的问题，但当前没有检索到能够支撑回答的已审核知识卡。我不会用模型常识补写药膳、功效或做法；你可以换用药材名、方剂名或条文标题查询，也可请运营人员先补充与审核相关资料。",
            "sources": [], "knowledge_titles": [], "model_generated": False,
            "degraded": False, "risk": None, "safety": "无已审核证据时不生成知识性结论。",
        })
    index_only = evidence and all(item["summary"].startswith("用于认识") for item in evidence)
    if index_only:
        titles = "、".join(knowledge_titles)
        return ok({
            "reply": f"我查到了已审核卡片“{titles}”，但当前摘要只标明了可学习的字段，没有收录具体原文和字段值。此时继续讲具体来源、性味或归经会变成无依据补写；请先由运营人员补齐并审核原文，之后我再按你的问题逐项讲解。",
            "sources": context.get("sources", []), "knowledge_titles": knowledge_titles,
            "model_generated": False, "degraded": False, "risk": None,
            "safety": context.get("safety", "证据摘要未收录的事实不由模型补写。"),
        })
    request_body = {
        "path": "npcChat:reply", "format": "convex_encoded_json",
        "args": [{
            "agentId": body.npc_id, "message": message,
            "history": [item.model_dump() for item in body.history[-6:]], "evidence": evidence,
        }],
    }
    try:
        response = httpx.post(
            f"{settings.convex_url.rstrip('/')}/api/action", json=request_body,
            headers={"Convex-Client": "herbal-town-fastapi"}, timeout=60.0, trust_env=False,
        )
        response.raise_for_status()
        payload = response.json()
        if payload.get("status") != "success" or not payload.get("value", {}).get("reply"):
            raise RuntimeError(payload.get("errorMessage", "Convex NPC action failed"))
        return ok({
            "reply": payload["value"]["reply"], "sources": context.get("sources", []),
            "knowledge_titles": knowledge_titles,
            "model_generated": True, "degraded": False, "risk": None,
            "safety": context.get("safety", "仅用于文化学习，不构成诊断或处方。"),
        })
    except (httpx.HTTPError, ValueError, RuntimeError, KeyError):
        grounded = context.get("grounded_output")
        reply = NPC_CASUAL_FALLBACKS[body.npc_id] if casual else (grounded["text"] if grounded else context.get("notice", "暂时无法查阅已审核知识，请稍后重试。"))
        return ok({
            "reply": reply, "sources": context.get("sources", []),
            "knowledge_titles": knowledge_titles,
            "model_generated": False, "degraded": True, "risk": None,
            "safety": context.get("safety", "模型不可用时仅返回已审核知识。"),
        })


@router.get("/tasks")
def tasks(user: User = Depends(get_current_user)):
    return ok({"solar_term": _solar_term(), "items": TASKS})


@router.get("/city-presets")
def city_presets(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """四城只是运营优先级，不代表事实已核验或模板已发布。"""
    items = []
    for preset in GUANGXI_FOCUS_CITIES:
        asset = db.scalar(select(TownCityAsset).where(TownCityAsset.city_id == preset["city_id"]))
        items.append({**preset, "asset_status": ASSET_STATUS_LABEL.get(asset.asset_status, "未导入") if asset else "未导入", "preview_ready": bool(asset)})
    return ok({"province": "广西壮族自治区", "items": items, "notice": "城市资料进入小镇 NPC 或公开地图前，必须补充来源并完成运营审核。"})


def _city_asset_or_404(db: Session, city_id: str) -> TownCityAsset:
    asset = db.scalar(select(TownCityAsset).where(TownCityAsset.city_id == city_id.strip().lower()))
    if not asset:
        raise HTTPException(404, "城市资产不存在")
    return asset


@router.get("/city-assets")
def city_assets(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(TownCityAsset).order_by(TownCityAsset.hometown.asc())).all()
    return ok({"items": [asset_payload(row) for row in rows], "total": len(rows), "notice": "城市资产仅在通过事实、版权、去水印和运营审核后才会返回公共地图地址。"})


@router.get("/public/city-assets")
def public_city_assets(db: Session = Depends(get_db)):
    """首页可匿名读取审核状态与预览网格；未通过发布门禁的原图地址仍不返回。"""
    rows = db.scalars(select(TownCityAsset).order_by(TownCityAsset.hometown.asc())).all()
    items = []
    for row in rows:
        payload = asset_payload(row)
        for key in ("source_map_image", "source_refs", "review_comment", "reviewer_id"):
            payload.pop(key, None)
        items.append(payload)
    return ok({"items": items, "total": len(items), "notice": "未通过事实、版权、去水印和运营审核的资产仅供内容结构预览。"})


@router.get("/public/knowledge-cards")
def public_knowledge_cards():
    """已审核知识卡与地标的匿名只读出口，供建构期静态页生成使用；仅返回 APPROVED_KNOWLEDGE。"""
    cards = [{key: card[key] for key in ("id", "type", "title", "summary", "source", "scopes") if key in card} for card in APPROVED_KNOWLEDGE]
    scenes = [{key: scene[key] for key in ("id", "name", "subtitle", "description", "season") if key in scene} for scene in SCENES]
    return ok({"cards": cards, "scenes": scenes, "notice": "知识卡均来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。"})


@router.get("/public/tcm-cards")
def public_tcm_cards():
    """英文 TCM 科普卡的匿名只读出口；为 APPROVED_KNOWLEDGE 已审核卡的文化科普改编（base_id 指回原卡）。"""
    cards = [{key: card[key] for key in ("id", "base_id", "type", "title", "summary", "sections", "source", "scopes") if key in card} for card in TCM_CARDS_EN]
    return ok({"cards": cards, "notice": "English TCM study cards adapt approved knowledge cards for cultural learning only; not medical advice, diagnosis, or prescription."})


@router.get("/city-assets/{city_id}")
def city_asset(city_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return ok(asset_payload(_city_asset_or_404(db, city_id)))


@router.post("/city-assets/{city_id}/governance")
def update_city_asset_governance(city_id: str, body: TownCityAssetGovernanceUpdate, db: Session = Depends(get_db), reviewer: User = Depends(require_roles("admin", "operator", "doctor"))):
    asset = _city_asset_or_404(db, city_id)
    for source_ref in body.source_refs:
        parsed = urlparse(source_ref)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise HTTPException(422, "城市资产来源必须是 http(s) 链接")
    if body.map_image and not (body.map_image.startswith("/uploads/") or body.map_image.startswith("/town/assets/")):
        raise HTTPException(422, "地图地址必须使用本地 /uploads 或 /town/assets 路径")
    asset.rights_status = body.rights_status
    asset.watermark_status = body.watermark_status
    asset.fact_check_status = body.fact_check_status
    asset.source_refs_json = json.dumps(body.source_refs, ensure_ascii=False)
    asset.map_image = body.map_image.strip()
    asset.asset_status = 0
    asset.review_comment = "运营资料已更新，需重新提交审核。"
    asset.reviewer_id = reviewer.id
    asset.reviewed_at = None
    asset.published_at = None
    db.commit()
    db.refresh(asset)
    return ok(asset_payload(asset), msg="城市资产治理资料已保存，状态已回到草稿")


@router.post("/city-assets/{city_id}/submit")
def submit_city_asset(city_id: str, db: Session = Depends(get_db), reviewer: User = Depends(require_roles("admin", "operator", "doctor"))):
    asset = _city_asset_or_404(db, city_id)
    if asset.asset_status not in {0, 3}:
        raise HTTPException(409, "当前城市资产状态不能提交")
    asset.asset_status = 1
    asset.submitted_at = datetime.utcnow()
    asset.review_comment = ""
    db.commit()
    return ok(asset_payload(asset), msg="城市资产已提交运营审核")


@router.post("/city-assets/{city_id}/review")
def review_city_asset(city_id: str, body: TownCityAssetReviewDecision, db: Session = Depends(get_db), reviewer: User = Depends(require_roles("admin", "operator", "doctor"))):
    asset = _city_asset_or_404(db, city_id)
    if asset.asset_status != 1:
        raise HTTPException(409, "只有待审核城市资产可以审核")
    if body.decision == "approve":
        payload = asset_payload(asset)
        blockers = [key for key, passed in payload["publish_gate"].items() if key != "asset_reviewed" and not passed]
        if blockers:
            raise HTTPException(409, "城市资产仍缺少发布条件: " + ", ".join(blockers))
        asset.asset_status = 2
        asset.published_at = datetime.utcnow()
    else:
        asset.asset_status = 3
        asset.published_at = None
    asset.reviewer_id = reviewer.id
    asset.review_comment = body.comment.strip()
    asset.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(asset)
    return ok(asset_payload(asset), msg="城市资产审核结果已保存")


# ── CityPack v1 校验与转换 ──────────────────────────────────────────

@router.get("/citypack/schema")
def citypack_schema(user: User = Depends(get_current_user)):
    """返回 CityPack v1 JSON Schema。"""
    return ok(load_schema())


@router.post("/citypack/validate")
def citypack_validate(body: dict, user: User = Depends(get_current_user)):
    """校验 CityPack v1 数据包。"""
    result = validate_citypack(body)
    return ok(result)


@router.get("/citypack/{city_id}/convert")
def citypack_convert(city_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "operator"))):
    """将现有城市资产转换为 CityPack v1 格式并校验。"""
    asset = _city_asset_or_404(db, city_id)
    from app.services.city_assets import _json_list
    raw_asset = {
        "city_id": asset.city_id,
        "hometown": asset.hometown,
        "province": asset.province,
        "name_en": asset.name_en,
        "description": asset.description,
        "map_image": asset.map_image,
        "width": asset.width,
        "height": asset.height,
        "tile_dim": asset.tile_dim,
        "tiles_w": asset.tiles_w,
        "tiles_h": asset.tiles_h,
        "walkable": _json_list(asset.walkable_json),
        "npc_spawns": _json_list(asset.npc_spawns_json),
        "source_refs": _json_list(asset.source_refs_json),
        "landmarks": json.loads(asset.features_json or "[]") if asset.features_json else [],
        "asset_status": asset.asset_status,
        "rights_status": asset.rights_status,
        "watermark_status": asset.watermark_status,
    }
    pack = convert_legacy_asset(raw_asset)
    result = validate_citypack(pack)
    return ok({"pack": pack, "validation": result})


@router.get("/progress")
def progress(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return ok(_progress_payload(db, user))


@router.post("/tasks/{task_id}/progress")
def update_progress(task_id: str, body: TownTaskProgressUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = next((item for item in TASKS if item["id"] == task_id), None)
    if not task:
        raise HTTPException(404, "小镇任务不存在")
    row = db.scalar(select(TownTaskProgress).where(TownTaskProgress.user_id == user.id, TownTaskProgress.task_id == task_id))
    if not row:
        row = TownTaskProgress(user_id=user.id, task_id=task_id)
        db.add(row)
    value = min(body.progress, task["target"])
    row.progress = value
    row.completed_at = datetime.utcnow() if value >= task["target"] else None
    db.commit()
    return ok(_progress_payload(db, user))


def _city_profile_payload(profile: TownCityProfile | None):
    if not profile:
        return None
    try:
        landmarks = json.loads(profile.landmarks_json or "[]")
    except json.JSONDecodeError:
        landmarks = []
    return {"hometown": profile.hometown, "province": profile.province, "style": profile.style, "landmarks": landmarks, "generated_at": profile.generated_at.isoformat(), "updated_at": profile.updated_at.isoformat() if profile.updated_at else None, "health_data_shared": False}


@router.get("/city-profile")
def city_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = db.scalar(select(TownCityProfile).where(TownCityProfile.user_id == user.id))
    return ok(_city_profile_payload(profile))


@router.put("/city-profile")
def upsert_city_profile(body: TownCityProfileUpsert, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    landmarks = []
    for item in body.landmarks:
        value = item.strip()[:24]
        if value and value not in landmarks:
            landmarks.append(value)
        if len(landmarks) >= 5:
            break
    profile = db.scalar(select(TownCityProfile).where(TownCityProfile.user_id == user.id))
    if not profile:
        profile = TownCityProfile(user_id=user.id)
        db.add(profile)
    profile.hometown = body.hometown.strip()
    profile.province = body.province.strip()
    profile.style = body.style
    profile.landmarks_json = json.dumps(landmarks, ensure_ascii=False)
    profile.generated_at = datetime.utcnow()
    db.commit()
    db.refresh(profile)
    return ok(_city_profile_payload(profile), msg="家乡像素名片已保存")


@router.post("/clinic-entry")
def clinic_entry(scene_id: str = Query("clinic"), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if scene_id not in {scene["id"] for scene in SCENES}:
        raise HTTPException(404, "小镇场景不存在")
    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.utcnow() + timedelta(seconds=settings.town_ticket_ttl_seconds)
    token_hash = _hash_ticket(raw_token)
    ticket = TownEntryTicket(token_hash=token_hash, user_id=user.id, scene_id=scene_id, expires_at=expires_at)
    db.add(ticket)
    db.flush()
    _record_ticket_event(db, token_hash, "issued", ticket)
    db.commit()
    params = urlencode({"ticket": raw_token, "redirect": "/home", "source": "herbal-town", "scene": scene_id})
    clinic_base = settings.clinic_frontend_url.rstrip("/")
    return ok({"status": "handoff", "target": "tcm-clinic", "url": f"{clinic_base}/clinic/entry?{params}", "ticket_expires_at": expires_at.isoformat(), "one_time": True, "context": {"scene_id": scene_id, "user_id": user.id, "health_data_shared": False}, "notice": "票据仅可消费一次，健康资料不会从小镇传入 NPC 记忆。"})


@router.post("/town-entry")
def town_entry(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """签发小程序进入网页版漫游记的一次性票据，仅交接身份，不交接健康资料。"""
    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.utcnow() + timedelta(seconds=settings.town_ticket_ttl_seconds)
    token_hash = _hash_ticket(raw_token)
    ticket = TownEntryTicket(token_hash=token_hash, user_id=user.id, scene_id="town", expires_at=expires_at)
    db.add(ticket)
    db.flush()
    _record_ticket_event(db, token_hash, "issued", ticket, "mini-program-town-handoff")
    db.commit()
    town_base = settings.town_frontend_url.rstrip("/")
    params = urlencode({"ticket": raw_token, "source": "wechat-miniprogram", "scene": "town"})
    return ok({"status": "handoff", "target": "herbal-town", "url": f"{town_base}/town/canvas-town/?{params}", "ticket_expires_at": expires_at.isoformat(), "one_time": True, "context": {"user_id": user.id, "health_data_shared": False}})


@router.post("/town-entry/consume")
def consume_town_entry(body: TownEntryTicketConsume, db: Session = Depends(get_db)):
    """消费小程序漫游票据并签发同一用户的短期网页 JWT。"""
    token_hash = _hash_ticket(body.ticket)
    ticket = db.scalar(select(TownEntryTicket).where(TownEntryTicket.token_hash == token_hash))
    now = datetime.utcnow()
    if not ticket or ticket.scene_id != "town":
        _record_ticket_event(db, token_hash, "invalid", detail="漫游票据不存在或类型不符")
        db.commit()
        raise HTTPException(410, "小镇入口票据不存在或已失效")
    if ticket.used_at is not None:
        _record_ticket_event(db, token_hash, "replayed", ticket, "重复消费")
        db.commit()
        raise HTTPException(410, "小镇入口票据已经使用")
    if ticket.expires_at <= now:
        _record_ticket_event(db, token_hash, "expired", ticket, "超过有效期")
        db.commit()
        raise HTTPException(410, "小镇入口票据已过期")
    user = db.get(User, ticket.user_id)
    if not user or user.status != 1:
        _record_ticket_event(db, token_hash, "invalid", ticket, "用户不可用")
        db.commit()
        raise HTTPException(401, "用户不可用")
    ticket.used_at = now
    _record_ticket_event(db, token_hash, "consumed", ticket, "mini-program-town-handoff")
    db.commit()
    return ok({"status": "accepted", "token": create_token(user.id, user.role), "user": {"id": user.id, "username": user.username, "real_name": user.real_name, "role": user.role, "avatar": user.avatar}, "scene_id": "town", "health_data_shared": False})


@router.post("/clinic-entry/consume")
def consume_clinic_entry(body: TownEntryTicketConsume, db: Session = Depends(get_db)):
    token_hash = _hash_ticket(body.ticket)
    ticket = db.scalar(select(TownEntryTicket).where(TownEntryTicket.token_hash == token_hash))
    now = datetime.utcnow()
    if not ticket:
        _record_ticket_event(db, token_hash, "invalid", detail="票据不存在或已被伪造")
        db.commit()
        raise HTTPException(410, "医馆入口票据不存在或已失效")
    if ticket.used_at is not None:
        _record_ticket_event(db, token_hash, "replayed", ticket, "重复消费")
        db.commit()
        raise HTTPException(410, "医馆入口票据已经使用")
    if ticket.expires_at <= now:
        _record_ticket_event(db, token_hash, "expired", ticket, "超过有效期")
        db.commit()
        raise HTTPException(410, "医馆入口票据已过期")
    ticket.used_at = now
    _record_ticket_event(db, token_hash, "consumed", ticket)
    db.commit()
    return ok({"status": "accepted", "redirect": "/home", "scene_id": ticket.scene_id, "user_id": ticket.user_id, "health_data_shared": False, "consumed_at": now.isoformat(), "notice": "入口已确认，请在经方医馆独立完成问诊；小镇 NPC 不会读取健康资料。"})
