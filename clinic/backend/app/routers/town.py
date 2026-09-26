"""本草药膳小镇的地图、审核知识、学习任务与医馆入口网关。"""

from __future__ import annotations

from datetime import datetime, timedelta
from collections import defaultdict, deque
import hashlib
import json
from pathlib import Path
import re
import secrets
from threading import Lock
import time
from zoneinfo import ZoneInfo
from urllib.parse import urlencode, urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, get_db, require_roles
from app.models import KnowledgeItem, TownCityAsset, TownCityProfile, TownEntryTicket, TownEntryTicketEvent, TownTaskProgress, User
from app.schemas import TownCityAssetGovernanceUpdate, TownCityAssetReviewDecision, TownCityProfileUpsert, TownEntryTicketConsume, TownKnowledgeContextRequest, TownModelCredentialInput, TownModelSwitchRequest, TownNpcChatRequest, TownTaskProgressUpdate, ok
from app.services.city_assets import ASSET_STATUS_LABEL, asset_payload
from app.services.citypack import validate_citypack, convert_legacy_asset, load_schema
from app.services.npc_guard import precheck_risk, check_scene_authority, format_response_with_sources, compose_grounded_output
from app.services.food_medicinal_catalog import APPROVED_FOOD_MEDICINAL_CARDS
from app.services.seasonal_food import APPROVED_SEASONAL_FOOD_CARDS, PENDING_NOTICE, seasonal_card_for_term
from app.services.model_credentials import ModelCredentialError, activate_credential, active_completion, audit as audit_model_credential, delete_credential, model_settings_state, save_credential, test_connection
from app.core.security import create_token

router = APIRouter(prefix="/api/town", tags=["本草药膳小镇"])

_MODEL_CONFIG_ATTEMPTS: dict[int, deque[float]] = defaultdict(deque)
_MODEL_CONFIG_ATTEMPTS_LOCK = Lock()
_EVIDENCE_REQUIRED = re.compile(r"功效|作用|主治|疗效|治疗|治愈|处方|开方|剂量|用量|多少克|怎么吃|一起吃|同食|做法|食谱|菜谱|烹饪步骤|煮多久|储存|保存|怎么挑|来源|产地|药膳|方剂|经方|配伍|禁忌|归经|性味|炮制|减肥|孕期|孕妇|儿童|过敏|症状|病情|能不能吃|可不可以吃|适不适合吃")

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

NPC_AGENT_BRIEFS = {
    "li-shizhen": "你是本草仙翁李时珍，药膳小镇的虚拟角色：走遍山河尝百草的老神仙，慈祥风趣，最爱讲本草背后的故事与传说。",
    "old-herbalist": "你是炉鼎仙匠，百草园的虚拟角色：在炼丹炉边修行千年的炮制火仙，脾气爽朗，说起炮制手艺就眉飞色舞。",
    "seasonal-dietitian": "你是四时仙厨，药膳食坊的虚拟角色：执掌二十四节气灶台的仙厨，说话温软带着烟火气，跟着节气换菜单。",
    "diet-kitchenkeeper": "你是聚仙楼掌柜，药材集市的虚拟角色：仙界食肆的掌柜，豪爽健谈，最爱给客人推荐时令美味和新到食材。",
    "clinic-guide": "你是济世医仙，经方医馆的虚拟角色：悬壶济世的医仙，语调平和神秘，负责给游客讲医馆的传说与小镇的规矩。",
    "safety-inspector": "你是巡山灵官，药材集市的虚拟角色：守护小镇秩序的仙官，严肃中带点冷幽默，爱讲集市规矩和山间奇谈。",
}


def _limit_model_config_attempts(user_id: int) -> None:
    now = time.monotonic()
    with _MODEL_CONFIG_ATTEMPTS_LOCK:
        attempts = _MODEL_CONFIG_ATTEMPTS[user_id]
        while attempts and now - attempts[0] > 60:
            attempts.popleft()
        if len(attempts) >= 8:
            raise HTTPException(status_code=429, detail="操作过于频繁，请一分钟后再试")
        attempts.append(now)


def _require_trusted_origin(request: Request) -> None:
    origin = request.headers.get("origin", "").rstrip("/")
    if not origin:
        return
    origin_host = urlparse(origin).netloc.lower()
    request_host = request.headers.get("host", "").lower()
    if origin_host and origin_host == request_host:
        return
    allowed = {item.strip().rstrip("/") for item in settings.cors_origins.split(",") if item.strip()}
    allowed.update({settings.clinic_frontend_url.rstrip("/"), settings.town_frontend_url.rstrip("/")})
    if origin not in allowed:
        raise HTTPException(status_code=403, detail="不允许从该页面修改生产模型配置")


def _npc_model_messages(
    npc_id: str,
    message: str,
    history: list,
    evidence: list[dict],
    conversation_kind: str = "visitor",
    counterpart_name: str = "",
    message_type: str = "continue",
) -> list[dict[str, str]]:
    evidence_text = "\n".join(
        f"- {item['title']}：{item['summary']}（来源：{item['source']}；版本：{item['version']}）"
        for item in evidence
    ) or "本轮没有匹配的已审核证据。"
    safe_counterpart = counterpart_name.replace("\n", " ").replace("\r", " ").strip()[:32]
    if conversation_kind == "npc":
        counterpart_rule = (
            f"你正在与另一位小镇居民“{safe_counterpart or '小镇居民'}”自主交谈，不要把对方称为访客。"
            "用自然中文承接对方，不要循环问候；可以聊小镇见闻、学习地标和资料审核，"
            "但不得凭模型常识补写任何药材、方剂、药膳或医疗事实。"
        )
        turn_rule = {
            "start": "本轮请自然开启话题，并给对方留下可回应的内容。",
            "continue": "本轮请直接承接对方最后一句，推进一个具体话题。",
            "leave": "本轮请用一句自然的话结束交谈，不再提出新问题。",
        }[message_type]
    else:
        counterpart_rule = "你正在与一位小镇访客交谈，直接回应当前问题。"
        turn_rule = "访客未主动结束前不要告别，并在合适时给出一个可选的下一步问题。"
    system = (
        f"{NPC_AGENT_BRIEFS[npc_id]}\n"
        f"{counterpart_rule}\n{turn_rule}\n"
        "问候、玩法、导航和普通交流要自然直接，不复述用户整句问题，不重复自我介绍。\n"
        "回复必须是纯文本：不要使用任何 Markdown 标记（**、#、-、` 等符号），对话气泡不渲染这些标记；"
        "需要列举时直接用文字或数字写成自然的句子。\n"
        "只回应最新这一条消息，不要臆测或声称访客重复提问、连问多遍。\n"
        "通常用40至160字回答，使用中文。\n"
        "不诊断、不开方、不给具体剂量或个体化用药建议；个人健康问题引导进入经方医馆。\n"
        "药材、方剂、药膳做法、地方习俗和医疗相关事实只能使用下列已审核证据，证据未写出的内容不得补写。\n"
        f"# 已审核证据\n{evidence_text}"
    )
    return [
        {"role": "system", "content": system},
        *[{"role": item.role, "content": item.text} for item in history[-6:]],
        {"role": "user", "content": message},
    ]


def _is_casual_npc_message(message: str) -> bool:
    normalized = message.lower().strip(" \t\r\n，,。.!！?？呀啊哦呢嘛～~")
    if normalized in {"你好", "您好", "嗨", "哈喽", "hello", "hi", "你是谁", "你能做什么", "谢谢", "多谢"}:
        return True
    navigation_fragments = (
        "怎么玩", "怎么聊", "怎么操作", "介绍小镇", "小镇玩法", "能聊什么", "能做什么",
    )
    return any(fragment in normalized for fragment in navigation_fragments)


def _knowledge_item_summary(item: KnowledgeItem) -> str:
    """把已审核目录卡的结构化分段作为 NPC 证据，避免只传一条空泛摘要。"""
    parts = [item.summary]
    try:
        payload = json.loads(item.content or "{}")
    except (TypeError, ValueError):
        payload = {}
    for section in payload.get("sections", []):
        if section.get("heading") and section.get("body"):
            parts.append(f"{section['heading']}：{section['body']}")
    return "\n".join(parts)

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
        "title": "桂枝｜先分清桂枝、桂皮，再读本草字段",
        "summary": "从植物部位、名称辨析、传统性味字段和经典阅读入口认识桂枝。桂枝、桂皮、肉桂不能因为名称相近就互相替代；传统性味与归经是学习分类语言，不等于个人用药建议。",
        "source": "项目审核本草卡片 · v2（传统字段需核对原文）",
        "evidence_complete": False,
        "scopes": ["herb", "classic"],
    },
    {
        "id": "herb-ginger-processing",
        "type": "processing",
        "title": "生姜｜怎么挑、怎么存、鲜姜和干姜怎么分",
        "summary": "选表皮完整、颜色自然、质地坚硬且无霉变的姜；家庭储存重在阴凉、通风、干燥。鲜姜、干姜和中药材炮制品属于不同处理语境，家庭切片或爆香不能直接等同于炮制；软烂、霉点、黏液或异味时停止使用。",
        "keywords": ["生姜", "姜", "嫩姜", "老姜", "干姜", "炮制", "储存", "发霉", "变质", "怎么挑", "怎么存"],
        "sections": [
            {"heading": "买姜先看四件事", "body": "选表皮完整、颜色自然、块体饱满、质地坚硬的生姜。避开软化、出水、有黏液、虫蛀、霉变、腐烂或切口明显变褐变黑的姜；出现刺鼻的异常气味也不要购买。"},
            {"heading": "家庭怎么保存", "body": "放在阴凉、通风、干燥处，避免阳光直射和潮湿闷袋，不要与强气味物品混放，并定期检查状态。药典中的药材贮藏要求是药材标准，不能直接替代厨房食品保存说明。"},
            {"heading": "鲜姜、干姜、炮制品不是一回事", "body": "鲜姜是日常厨房食材；干姜是经过干燥处理的另一种材料；炮制是中药材加工语境中的专业术语。家庭切片、爆香或煮汤不能直接等同于药材炮制，也不能自行把不同名称的材料互换。"},
            {"heading": "看到异常怎么办", "body": "看到软烂、霉点、黏液、酸败味或明显变色时，不要把异常部分混入食物，也不要只削掉一点来掩盖明显腐败。来源、品名或状态说不清楚时，先停止使用并咨询食品或药材专业人员。"},
            {"heading": "拿回家就能做的观察", "body": "记录品名、购买日期、外观、气味、储存位置和几天后的变化。这样能把“挑选”和“储存”变成可复查的观察，而不是只背一个泛化的功效标签。"}
        ],
        "source": "广州市南沙区市场监管局食品安全提示（2026）· 国家卫生健康委食药物质目录",
        "scopes": ["processing", "source"],
    },
    {
        "id": "seasonal-autumn",
        "type": "seasonal-food",
        "title": "立秋｜把节气变成一张可观察的餐桌记录",
        "summary": "立秋是传统历法中的节气节点。记录日期、天气、市场食材、家常做法和地域故事，把饮食文化观察与个人健康判断分开，不把节气饮食写成治病承诺。",
        "source": "2026年节气数据（香港天文台）· 项目节气食养观察卡",
        "scopes": ["seasonal-food", "ingredient", "allergy-warning"],
    },
    {
        "id": "compatibility-eighteen",
        "type": "compatibility",
        "title": "十八反｜把口诀当作复核提醒，不当成处方结论",
        "summary": "十八反是传统本草学习中的配伍警示口诀。学习时应核对版本、原文、注家和适用语境，不能把复杂传统压缩成自动判方或自行配伍依据；真实处方必须交由专业人员复核。",
        "source": "项目配伍安全规则库 · 传统文献版本与适用范围待复核",
        "scopes": ["compatibility", "review-status"],
    },
    {
        "id": "classic-safety",
        "type": "classic",
        "title": "经方条文｜用“原文—注家—医案”三栏读经典",
        "summary": "读经方资料时先区分原文、后世注解和医案，再记录版本、页码、证据、反证与未覆盖内容。医案属于特定条件下的记录，不能直接当成普遍诊疗结论。",
        "source": "经方学习导读 · 版本、原文与医案需逐条核对",
        "scopes": ["classic", "clause", "case"],
    },
]

# 官方药典目录核验后的食药物质卡：只加载编译产物中 status=approved 的子集。
# 21 条别名/未直接命中项仍留在审核清单，不进入 NPC 上下文。
APPROVED_KNOWLEDGE.extend(APPROVED_FOOD_MEDICINAL_CARDS)

# 节气食养卡：知识目录经 doctor + operator/admin 双签核编译后的 approved 子集（未签核卡为空集）。
APPROVED_KNOWLEDGE.extend(APPROVED_SEASONAL_FOOD_CARDS)

# 英文 TCM 科普卡：APPROVED_KNOWLEDGE 已审核知识卡的文化科普改编（base_id 指向原卡以继承证据链），
# 内容与其享单一数据源 app/data/tcm_cards_en.json（静态页生成器也直读该文件）。
# 仅用于海外访客的文化学习与 SEO 静态页生成，不含诊断、处方、剂量或疗效表述。
TCM_CARDS_EN_PATH = Path(__file__).resolve().parents[1] / "data" / "tcm_cards_en.json"


def _load_tcm_cards_en() -> list[dict]:
    """英文卡公开门禁：数据文件 status != approved（对齐 manifest 的 pending_review）一律不输出。"""
    try:
        payload = json.loads(TCM_CARDS_EN_PATH.read_text(encoding="utf-8"))
        if payload.get("status") != "approved":
            return []
        return payload["cards"]
    except (OSError, KeyError, TypeError, ValueError):
        return []


TCM_CARDS_EN = _load_tcm_cards_en()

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

# 一季四个连续主题单元（见 docs/学习体系规划.md）：把单次打卡任务组织成
# "认百草 → 识节气 → 辨配伍 → 读经方"的递进学习路径，回应"体系价值"的评审质疑。
UNITS = [
    {"id": "unit-herbs", "title": "认百草", "description": "从药材来源、性味到炮制核对，建立“先学来源，再谈应用”的习惯。", "task_ids": ["herb-observation", "herb-source"]},
    {"id": "unit-seasons", "title": "识节气", "description": "把节气变成可观察的餐桌记录，学会阅读药膳步骤与安全提示。", "task_ids": ["solar-term-card", "recipe-reading", "food-memory-share"]},
    {"id": "unit-safety", "title": "辨配伍", "description": "认识配伍警示与医馆安全边界，知道何时必须交给专业复核。", "task_ids": ["compatibility-basics", "clinic-safety-tour"]},
    {"id": "unit-classics", "title": "读经方", "description": "用“原文—注家—医案”三栏阅读经典，并给学习笔记标注来源。", "task_ids": ["classic-reading", "source-check"]},
]

GUANGXI_FOCUS_CITIES = [
    {"city_id": "nanning", "hometown": "南宁市", "province": "广西壮族自治区", "style": "water-town", "focus": "首府药膳与大健康内容枢纽", "status": "资料待运营补齐"},
    {"city_id": "fangchenggang", "hometown": "防城港市", "province": "广西壮族自治区", "style": "mountain", "focus": "沿海食材、边关与民族药膳", "status": "资料待运营补齐"},
    {"city_id": "guilin", "hometown": "桂林市", "province": "广西壮族自治区", "style": "ancient-city", "focus": "山水文旅与地方药膳故事", "status": "资料待运营补齐"},
    {"city_id": "yulin", "hometown": "玉林市", "province": "广西壮族自治区", "style": "plain", "focus": "中药材流通与药食同源产业", "status": "资料待运营补齐"},
]

SOLAR_TERMS_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "solar_terms.json"
LEGACY_SOLAR_TERMS_2026_PATH = Path(__file__).resolve().parents[1] / "data" / "solar_terms_2026.json"
SOLAR_TERMS_FALLBACK = [(1, 5, "小寒"), (1, 20, "大寒"), (2, 4, "立春"), (2, 19, "雨水"), (3, 5, "惊蛰"), (3, 20, "春分"), (4, 4, "清明"), (4, 20, "谷雨"), (5, 5, "立夏"), (5, 21, "小满"), (6, 5, "芒种"), (6, 21, "夏至"), (7, 7, "小暑"), (7, 23, "大暑"), (8, 7, "立秋"), (8, 23, "处暑"), (9, 7, "白露"), (9, 23, "秋分"), (10, 8, "寒露"), (10, 23, "霜降"), (11, 7, "立冬"), (11, 22, "小雪"), (12, 7, "大雪"), (12, 22, "冬至")]


# 节气日历按年份进程内缓存：/progress、/tasks 每个请求都会用到，避免重复读文件
_SOLAR_TERMS_CACHE: dict[int, list[tuple[int, int, str]]] = {}


def _load_solar_terms(year: int) -> list[tuple[int, int, str]]:
    cached = _SOLAR_TERMS_CACHE.get(year)
    if cached:
        return cached
    try:
        payload = json.loads(SOLAR_TERMS_DATA_PATH.read_text(encoding="utf-8"))
        year_entry = payload["years"].get(str(year))
        if year_entry:
            terms = [(item["month"], item["day"], item["name"]) for item in year_entry["terms"]]
            _SOLAR_TERMS_CACHE[year] = terms
            return terms
    except (OSError, KeyError, TypeError, ValueError):
        pass
    if year == 2026:
        # 兼容旧版单年份文件（2026 香港天文台对照数据保留作锚点）
        try:
            payload = json.loads(LEGACY_SOLAR_TERMS_2026_PATH.read_text(encoding="utf-8"))
            terms = [(item["month"], item["day"], item["name"]) for item in payload["terms"]]
            _SOLAR_TERMS_CACHE[year] = terms
            return terms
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
    done_by_task = {item["id"]: item["completed"] for item in items}
    units = []
    for unit in UNITS:
        done_count = sum(1 for task_id in unit["task_ids"] if done_by_task.get(task_id))
        units.append({
            "id": unit["id"],
            "title": unit["title"],
            "description": unit["description"],
            "task_ids": unit["task_ids"],
            "completed_count": done_count,
            "total_count": len(unit["task_ids"]),
            "completed": done_count == len(unit["task_ids"]),
        })
    return {"solar_term": _solar_term(), "completed_count": completed, "total_count": total, "percent": round(completed / total * 100) if total else 0, "points": points, "units": units, "items": items}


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


def _knowledge_context_data(scene_id: str, keyword: str, db: Session):
    scene = next((item for item in SCENES if item["id"] == scene_id), None)
    if not scene:
        raise HTTPException(404, "小镇场景不存在")

    # 医馆场景不通过 NPC 检索
    auth = check_scene_authority(scene_id)
    if not auth["authorized"]:
        return {"scene": scene, "items": [], "sources": [], "notice": auth["reason"], "safety": "个人健康资料不会注入小镇 NPC 记忆。"}

    # 风险预检
    if keyword:
        risk = precheck_risk(keyword)
        if risk["has_risk"]:
            return {
                "scene": scene,
                "items": [],
                "sources": [],
                "risk": {"type": risk["risk_type"], "redirect": risk["redirect"]},
                "notice": risk["message"],
                "safety": "越界医疗问题被安全引导。",
            }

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
    builtin_titles = {str(item["title"]) for item in approved}
    db_items = [{"id": str(item.id), "type": item.item_type, "title": item.title, "summary": _knowledge_item_summary(item), "source": item.source, "version": item.version, "review_status": "approved"} for item in items if item.title not in builtin_titles]
    all_items = approved + db_items

    # 格式化响应，附引用来源和安全声明
    response = format_response_with_sources(all_items, scene["name"])
    response["grounded_output"] = compose_grounded_output(all_items)
    return {"scene": scene, **response}


@router.get("/knowledge-context")
def knowledge_context(scene_id: str = Query(...), keyword: str = Query("", max_length=80), db: Session = Depends(get_db)):
    return ok(_knowledge_context_data(scene_id, keyword, db))


@router.post("/knowledge-context")
def knowledge_context_post(body: TownKnowledgeContextRequest, db: Session = Depends(get_db)):
    """供实时 Convex 对话复用同一套审核、风险和场景检索规则。"""
    return ok(_knowledge_context_data(body.scene_id, body.keyword, db))


@router.post("/npc-chat")
def npc_chat(body: TownNpcChatRequest, db: Session = Depends(get_db)):
    """两种小镇共用的 NPC 对话：闲聊自然生成，知识事实必须来自已审核证据。"""
    message = body.message.strip()
    scene_id = NPC_CHAT_SCENES[body.npc_id]
    context = _knowledge_context_data(scene_id, message, db)
    if context.get("risk"):
        return ok({
            "reply": context["notice"],
            "sources": [], "knowledge_titles": [], "model_generated": False,
            "degraded": True, "risk": context["risk"],
            "reason": "risk_precheck",
            "safety": "越界医疗问题被安全引导至医馆分流，未进入模型生成。",
        })
    # 去重：部分调用方会把刚入库的当前消息同时计入 history，导致模型看到重复提问
    trimmed_history = list(body.history)
    if trimmed_history and trimmed_history[-1].text.strip() == message:
        trimmed_history.pop()
    if not context.get("items"):
        previous_user_message = next(
            (item.text.strip() for item in reversed(trimmed_history) if item.role == "user" and item.text.strip()),
            "",
        )
        if previous_user_message:
            context = _knowledge_context_data(scene_id, previous_user_message[:80], db)

    approved_items = [
        item for item in context.get("items", [])[:8]
        if item.get("evidence_complete", True) is not False
    ]
    evidence = [{
        "title": str(item.get("title", "")), "summary": str(item.get("summary", "")),
        "source": str(item.get("source", "未标注来源")), "version": str(item.get("version", "未标注")),
        "evidence_complete": True,
    } for item in approved_items]
    knowledge_titles = [item["title"] for item in evidence]
    casual = _is_casual_npc_message(message)
    if not evidence and _EVIDENCE_REQUIRED.search(message):
        return ok({
            "reply": f"{NPC_CASUAL_FALLBACKS[body.npc_id]} 但这个问题需要已审核资料支持，目前没有找到匹配证据。",
            "sources": [], "knowledge_titles": [], "model_generated": False,
            "degraded": False, "risk": None, "reason": "no_approved_evidence",
            "safety": "无证据时不补造药材、药膳或医疗事实。",
        })
    try:
        reply, model_meta = active_completion(
            db,
            _npc_model_messages(
                body.npc_id,
                message,
                trimmed_history,
                evidence,
                body.conversation_kind,
                body.counterpart_name,
                body.message_type,
            ),
            max_tokens=350,
        )
        clean_reply = (
            reply[:1200]
            .replace("**", "")
            .replace("__", "")
        )
        clean_reply = "\n".join(line.lstrip("#").strip() if line.startswith("#") else line for line in clean_reply.split("\n"))
        return ok({
            "reply": clean_reply, "sources": [item["source"] for item in evidence],
            "knowledge_titles": knowledge_titles,
            "model_generated": True, "degraded": False, "risk": None,
            "reason": "model", "model": model_meta,
            "safety": context.get("safety", "仅用于文化学习，不构成诊断或处方。"),
        })
    except ModelCredentialError as exc:
        grounded = context.get("grounded_output") if evidence else None
        fallback = NPC_CASUAL_FALLBACKS[body.npc_id]
        reply = fallback if casual else (grounded["text"] if grounded else fallback)
        return ok({
            "reply": reply,
            "sources": context.get("sources", []) if evidence else [],
            "knowledge_titles": knowledge_titles, "model_generated": False,
            "degraded": True, "risk": None, "reason": exc.category,
            "safety": context.get("safety", "模型不可用时仅返回已审核知识或角色导航。"),
        })


@router.get("/admin/model-settings")
def admin_model_settings(db: Session = Depends(get_db), _: User = Depends(require_roles("admin"))):
    """返回供应商、模型与脱敏凭证元数据；永不返回密钥或密文。"""
    return ok(model_settings_state(db))


@router.post("/admin/model-settings")
def switch_admin_model(
    body: TownModelSwitchRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    """管理员切换到已保存的全局 NPC 模型。"""
    _require_trusted_origin(request)
    _limit_model_config_attempts(user.id)
    try:
        activate_credential(db, body.provider, body.model, user.id)
        return ok(model_settings_state(db), "模型已切换")
    except ModelCredentialError as exc:
        raise HTTPException(status_code=400, detail=exc.public_message) from exc


@router.post("/admin/model-credentials/test")
def test_admin_model_credential(
    body: TownModelCredentialInput,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    """低成本验证管理员输入的 Key；不保存、不回显，也不记录供应商响应正文。"""
    _require_trusted_origin(request)
    _limit_model_config_attempts(user.id)
    try:
        result = test_connection(body.provider, body.model, body.api_key, body.base_url)
        audit_model_credential(db, "test", body.provider, body.model, user.id, "success")
        db.commit()
        return ok(result, "连接成功")
    except ModelCredentialError as exc:
        audit_model_credential(db, "test", body.provider, body.model, user.id, "failed", exc.category)
        db.commit()
        raise HTTPException(status_code=400, detail=exc.public_message) from exc


@router.put("/admin/model-credentials")
def put_admin_model_credential(
    body: TownModelCredentialInput,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    """验证后加密保存平台级模型 Key，并将该模型设为全站生效。"""
    _require_trusted_origin(request)
    _limit_model_config_attempts(user.id)
    try:
        test_connection(body.provider, body.model, body.api_key, body.base_url)
        save_credential(db, body.provider, body.model, body.api_key, user.id, body.base_url)
        return ok(model_settings_state(db), "模型已安全保存并启用")
    except ModelCredentialError as exc:
        raise HTTPException(status_code=400, detail=exc.public_message) from exc


@router.delete("/admin/model-credentials/{provider}")
def delete_admin_model_credential(
    provider: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    """立即删除指定供应商密文；删除后无法从系统恢复明文。"""
    _require_trusted_origin(request)
    _limit_model_config_attempts(user.id)
    try:
        delete_credential(db, provider, user.id)
        return ok(model_settings_state(db), "模型凭证已删除")
    except ModelCredentialError as exc:
        raise HTTPException(status_code=404, detail=exc.public_message) from exc


@router.get("/tasks")
def tasks(user: User = Depends(get_current_user)):
    return ok({"solar_term": _solar_term(), "units": UNITS, "items": TASKS})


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
    """匿名出口只返回完整通过发布门禁的城市资产，不暴露内部审核状态。"""
    rows = db.scalars(select(TownCityAsset).order_by(TownCityAsset.hometown.asc())).all()
    items = []
    for row in rows:
        payload = asset_payload(row)
        if not payload["public_ready"]:
            continue
        public_keys = (
            "id", "city_id", "hometown", "province", "name_en", "description",
            "width", "height", "tile_dim", "tiles_w", "tiles_h", "walkable",
            "collision_available", "features", "npc_spawns", "map_image",
            "public_ready", "published_at",
        )
        items.append({key: payload[key] for key in public_keys})
    return ok({"items": items, "total": len(items), "notice": "仅返回已通过事实、版权、去水印和运营审核的城市资产。"})


@router.get("/public/knowledge-cards")
def public_knowledge_cards():
    """已审核知识卡与地标的匿名只读出口，供建构期静态页生成使用；仅返回 APPROVED_KNOWLEDGE。"""
    cards = []
    for card in APPROVED_KNOWLEDGE:
        public_card = {key: card[key] for key in ("id", "type", "title", "summary", "source", "source_ids", "official_entry", "version", "review_status", "reviewed_at", "review_basis", "safety_notice", "scopes", "keywords", "sections") if key in card}
        public_card.setdefault("review_status", "approved")
        public_card.setdefault("version", 1)
        public_card.setdefault("safety_notice", "仅用于文化学习，不构成诊断、处方或个体化用药建议。")
        cards.append(public_card)
    scenes = [{key: scene[key] for key in ("id", "name", "subtitle", "description", "season") if key in scene} for scene in SCENES]
    return ok({"cards": cards, "scenes": scenes, "notice": "知识卡均来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。"})


@router.get("/public/tcm-cards")
def public_tcm_cards():
    """英文 TCM 科普卡的匿名只读出口；仅当数据源 status=approved（人工审核通过）时返回。"""
    if not TCM_CARDS_EN:
        return ok({"cards": [], "notice": "英文知识卡（src-tcm-cards-en-v1）尚在内部审核中，审核通过前不对外发布。"})
    cards = [{key: card[key] for key in ("id", "base_id", "type", "title", "summary", "sections", "source", "scopes") if key in card} for card in TCM_CARDS_EN]
    return ok({"cards": cards, "notice": "English TCM study cards adapt approved knowledge cards for cultural learning only; not medical advice, diagnosis, or prescription."})


def _seasonal_card_payload(term: str) -> tuple[dict | None, str]:
    """当前节气的已审核食养卡：优先双签核编译卡，回退到 APPROVED_KNOWLEDGE 中以节气名开头的内置已审核卡（如立秋）。"""
    card = seasonal_card_for_term(term)
    if card:
        return card, "以下为当前节气的已审核当令食养卡，仅作文化学习参考，不构成诊断或处方建议。"
    builtin = next((item for item in APPROVED_KNOWLEDGE if str(item.get("title", "")).startswith(term)), None)
    if builtin:
        return {
            "id": builtin["id"],
            "term": term,
            "title": builtin["title"],
            "summary": builtin["summary"],
            "foods": [],
            "food_theme_traditional": None,
            "dish_name": None,
            "safety_notice": "文化学习记录，不构成诊断、处方或个体化建议；过敏、孕产、儿童、慢病请咨询专业人员或经方医馆。",
            "source": builtin.get("source", ""),
            "version": builtin.get("version", 1),
            "review_status": "approved",
            "page_url": f"/town/knowledge/{builtin['id']}/",
        }, "以下为当前节气的已审核食养卡，仅作文化学习参考，不构成诊断或处方建议。"
    return None, PENDING_NOTICE


@router.get("/public/solar-term")
def public_solar_term():
    """当前节气（UTC+8）的匿名只读出口：节气名 + 已审核当令食养卡（如有）。"""
    now = datetime.now(ZoneInfo("Asia/Shanghai"))
    solar_term = _solar_term(now)
    card, notice = _seasonal_card_payload(solar_term)
    return ok({"solar_term": solar_term, "date": now.date().isoformat(), "timezone": "Asia/Shanghai", "seasonal_card": card, "seasonal_notice": notice})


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
