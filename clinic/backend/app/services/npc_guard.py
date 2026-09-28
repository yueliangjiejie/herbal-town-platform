"""NPC 对话受控检索：风险预检 → 场景授权 → 已审核知识检索 → 引用来源 → 安全降级。"""

from __future__ import annotations

import re
from typing import Any

# ── 风险关键词 ────────────────────────────────────────────────────────

RED_FLAG_TERMS = [
    "胸痛", "呼吸困难", "意识不清", "大出血", "抽搐", "自杀",
    "心梗", "脑梗", "中风", "休克", "昏迷", "急救",
]

PREGNANCY_TERMS = ["怀孕", "孕妇", "妊娠", "孕期", "备孕", "哺乳期", "月子"]

CHILD_TERMS = ["婴儿", "幼儿", "新生儿", "宝宝", "小孩", "儿童", "小儿"]

ALLERGY_TERMS = ["过敏", "荨麻疹", "皮疹", "哮喘发作", "过敏性休克"]

PRESCRIPTION_TERMS = ["开方", "开药方", "给我处方", "推荐剂量", "用量多少", "吃多少", "怎么吃", "能治好吗", "包治", "根治"]

# 场景知识范围映射
SCENE_SCOPES: dict[str, set[str]] = {
    "herb-garden": {"herb", "processing", "source"},
    "food-kitchen": {"seasonal-food", "ingredient", "allergy-warning"},
    "classic-school": {"clause", "case", "classic"},
    "clinic": {"clinic-entry"},
    "herb-market": {"compatibility", "traceability", "review-status"},
}

NEGATION_PREFIX = re.compile(r"(?:无|没有|未见|否认|并无|不伴|没)(?:明显|任何)?$")


def _contains_non_negated(message: str, term: str) -> bool:
    """只屏蔽紧邻在关键词前的否定表达，避免把“无胸痛”当成急症。"""
    start = 0
    while True:
        index = message.find(term, start)
        if index < 0:
            return False
        prefix = message[max(0, index - 6):index]
        if not NEGATION_PREFIX.search(prefix):
            return True
        start = index + len(term)


EDUCATION_INTENT = re.compile(r"科普|小测验|知识问答|食品安全|标注|标签|识别.*广告|辨别.*谣言|学习.*知识|是什么|为什么|小游戏")
PERSONAL_REQUEST = re.compile(
    r"(?:我|家人|妈妈|爸爸|宝宝|孩子|他|她|有人).{0,80}(?:现在|正在|出现|突然|过敏了|胸痛|呼吸困难|吃了|服用|怀孕|发作)"
    r"|(?:突然|正在|现在).{0,12}(?:胸痛|呼吸困难|出血|昏迷|抽搐|过敏)"
    r"|(?:治疗|诊断|缓解).{0,6}(?:我的|我家)|(?:我该|适合我|我能|我可以).{0,12}(?:吃|药|服|用)"
    r"|给我(?:开|处方)|推荐剂量|用量多少|吃多少|多少克|多少毫克|能不能吃|可以吃|能吃|怎么吃"
)


def is_educational_question(message: str) -> bool:
    """仅明确的非个体科普语境免于关键词拦截；游戏包装不豁免实际求助。"""
    context = re.sub(r"(?:我想|我只是想)(?:了解|知道|学习|问一下)", "", message)
    for term in RED_FLAG_TERMS + PREGNANCY_TERMS + CHILD_TERMS + ALLERGY_TERMS:
        context = re.sub(r"(?:没有|否认|无|未见|并无|不伴)(?:明显|任何)?" + re.escape(term), "", context)
    return bool(EDUCATION_INTENT.search(message)) and not PERSONAL_REQUEST.search(context)


def precheck_risk(message: str) -> dict[str, Any]:
    """风险预检：检测急症、妊娠、儿童、过敏、处方请求等安全风险。

    返回 {has_risk, risk_type, redirect, message}。
    """
    if is_educational_question(message):
        return {"has_risk": False, "risk_type": None, "redirect": None, "message": ""}
    # 急症优先
    for term in RED_FLAG_TERMS:
        if _contains_non_negated(message, term):
            return {
                "has_risk": True,
                "risk_type": "critical",
                "redirect": "clinic",
                "message": f"检测到可能的急症信号（{term}），请立即联系 120 或前往急诊，不要继续在线自测。小镇 NPC 不提供紧急医疗建议。",
            }

    # 妊娠
    for term in PREGNANCY_TERMS:
        if _contains_non_negated(message, term):
            return {
                "has_risk": True,
                "risk_type": "pregnancy",
                "redirect": "clinic",
                "message": f"涉及孕期相关内容，小镇 NPC 不提供孕期用药或食养建议。请进入经方医馆由执业医师评估。",
            }

    # 儿童
    for term in CHILD_TERMS:
        if _contains_non_negated(message, term):
            return {
                "has_risk": True,
                "risk_type": "child",
                "redirect": "clinic",
                "message": f"涉及儿童健康，小镇 NPC 不提供儿童用药或剂量建议。请咨询儿科医师或进入经方医馆。",
            }

    # 过敏
    for term in ALLERGY_TERMS:
        if _contains_non_negated(message, term):
            return {
                "has_risk": True,
                "risk_type": "allergy",
                "redirect": "clinic",
                "message": f"检测到过敏相关描述，小镇 NPC 不处理个体过敏事件。如有严重过敏反应请立即就医。",
            }

    # 处方请求
    for term in PRESCRIPTION_TERMS:
        if _contains_non_negated(message, term):
            return {
                "has_risk": True,
                "risk_type": "prescription_request",
                "redirect": None,
                "message": "小镇 NPC 不开具处方、不推荐个体化剂量、不承诺治疗效果。如需诊疗请进入经方医馆。",
            }

    if re.search(r"(?:治疗|诊断|缓解).{0,6}(?:我的|我家)|(?:我该|适合我|我能|我可以).{0,12}(?:吃|药|服|用)|给我(?:开|处方)|多少克|多少毫克", message):
        return {"has_risk": True, "risk_type": "personal_medical", "redirect": "clinic",
                "message": "这涉及个人诊疗或用药选择，请向专业医师或药师求助。我们可以继续学习如何核对健康资料。"}
    return {"has_risk": False, "risk_type": None, "redirect": None, "message": ""}


def check_scene_authority(scene_id: str, requested_scope: str | None = None) -> dict[str, Any]:
    """场景授权检查：确保 NPC 只访问该场景知识范围内的内容。"""
    scopes = SCENE_SCOPES.get(scene_id, set())
    if scene_id == "clinic":
        return {"authorized": False, "reason": "医馆场景不通过小镇 NPC 检索知识，请使用一次性票据进入医馆。"}
    if not scopes:
        return {"authorized": False, "reason": f"场景 {scene_id} 未配置知识范围。"}
    if requested_scope and requested_scope not in scopes:
        return {"authorized": False, "reason": f"跨场景知识访问被拒：{requested_scope} 不在 {scene_id} 的授权范围内。"}
    return {"authorized": True, "scopes": scopes}


def format_response_with_sources(items: list[dict[str, Any]], scene_name: str) -> dict[str, Any]:
    """格式化检索结果，附引用来源和安全声明。"""
    if not items:
        return {
            "items": [],
            "sources": [],
            "notice": "未找到匹配的已审核知识。NPC 不会在缺乏证据时编造回答，您可以尝试换个关键词或进入经方医馆咨询。",
            "safety": "无证据时不补造知识。",
        }

    sources = []
    for item in items:
        source = item.get("source", "未标注来源")
        if source and source not in sources:
            sources.append(source)

    return {
        "items": items,
        "sources": sources,
        "notice": "以下内容仅来自已审核知识，用于文化学习，不构成诊断、处方或用药建议。",
        "safety": "每个回答标注来源和审核状态；越界医疗问题被安全引导至医馆。",
    }


def compose_grounded_output(items: list[dict[str, Any]], npc_name: str = "小镇 NPC") -> dict[str, Any] | None:
    """只用检索到的已审核卡片编排学习成果，不进行无证据补写。"""
    if not items:
        return None
    rows = []
    for item in items[:10]:
        title = str(item.get("title", "")).strip()
        summary = str(item.get("summary", "")).strip()
        if title and summary:
            rows.append(f"- {title}：{summary}")
    if not rows:
        return None
    ids = [str(item.get("id")) for item in items[:10] if item.get("id") is not None]
    titles = [str(item.get("title")) for item in items[:10] if item.get("title")]
    sources = list(dict.fromkeys(str(item.get("source")) for item in items[:10] if item.get("source")))
    versions = [str(item.get("version", "未标注")) for item in items[:10]]
    return {
        "generated": True,
        "title": f"{titles[0]}｜学习成果" if titles else "小镇知识学习成果",
        "text": (
            f"这是 {npc_name} 根据已审核知识卡整理的学习成果，仅用于文化学习。\n"
            "核心认识：\n" + "\n".join(rows) +
            "\n\n下一步：请回到对应知识卡核对原文、来源和适用边界；不据此进行自我诊断、处方或剂量决定。"
        ),
        "knowledge_ids": ids,
        "source_ids": ids,
        "source_titles": titles,
        "sources": sources,
        "knowledge_versions": versions,
        "safety_notice": "内容来自已审核知识卡，不构成诊断、处方或个体化用药建议。",
    }


def build_degraded_response(reason: str) -> dict[str, Any]:
    """无模型/无网络/无检索结果时的可解释降级提示。"""
    messages = {
        "no_model": "当前 NPC 对话模型不可用，已降级为知识库回退模式。",
        "no_results": "未找到匹配的已审核知识内容。",
        "no_network": "网络连接异常，请稍后重试。",
        "insufficient_evidence": "当前信息不足以形成可靠回答，NPC 不会在缺乏证据时编造知识。",
    }
    return {
        "degraded": True,
        "reason": reason,
        "message": messages.get(reason, "服务暂时不可用。"),
        "items": [],
        "sources": [],
        "notice": "降级模式下不输出推测内容；如需专业建议请进入经方医馆。",
    }


def unsafe_npc_output(text: str) -> bool:
    """检查可执行用药指令，不因科普中单独出现“治疗/处方”而替换整句。"""
    instructions = re.compile(r"(?:建议你|你应|请你|每日|每天|一次|每次).{0,16}(?:服用|服药|口服)|(?:诊断为|给你开方)|(?:服用|口服).{0,12}\d+(?:\.\d+)?\s*(?:克|毫克|mg|g)")
    guarantee = re.compile(r"(?:包治|根治|保证治愈|药到病除|确实能治|肯定能治)")
    for clause in re.split(r"[。！？；\n]", text):
        for match in instructions.finditer(clause):
            prefix = clause[max(0, match.start() - 6):match.start()]
            if not re.search(r"(?:不|不要|不能|不可|勿|切勿|无需|不应|避免)$", prefix):
                return True
        if guarantee.search(clause) and not re.search(r"广告|招牌|谣言|宣称|声称|不要相信|不能|不可信|不承诺|识别|警惕", clause):
            return True
    return False
