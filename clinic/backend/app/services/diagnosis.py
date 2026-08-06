from typing import Optional

RED_FLAGS = ["胸痛", "呼吸困难", "意识不清", "大出血", "抽搐", "自杀"]
NEGATIONS = ["无", "没有", "没", "不", "未"]
QUESTIONS = ["请问是更怕冷还是更怕热？有没有发热？", "有汗还是无汗？汗出后感觉如何？", "口渴吗？偏好冷饮还是热饮？", "请补充食欲、睡眠、大便和小便的情况。"]
DIMENSIONS = {
    "寒热": ["怕冷", "恶寒", "怕热", "发热", "烦热"], "汗出": ["有汗", "汗出", "无汗", "盗汗"], "口渴": ["口渴", "不渴", "冷饮", "热饮"],
    "饮食": ["食欲", "纳差", "不想吃"], "睡眠": ["睡眠", "失眠", "嗜睡"], "大便": ["大便", "便秘", "腹泻", "下利"], "小便": ["小便", "尿黄", "尿少"],
}

def _negated(text: str, index: int) -> bool:
    return any(word in text[max(0, index - 3):index] for word in NEGATIONS)

def has_red_flag(text: str) -> Optional[str]:
    for flag in RED_FLAGS:
        start = 0
        while (index := text.find(flag, start)) >= 0:
            if not _negated(text, index): return flag
            start = index + len(flag)
    return None

def next_question(message_count: int) -> str:
    return QUESTIONS[min(message_count, len(QUESTIONS) - 1)]

def build_report(text: str) -> dict:
    cold_words = [word for word in ["怕冷", "恶寒", "无汗", "清稀"] if word in text]
    heat_words = [word for word in ["怕热", "口渴", "烦热", "色黄"] if word in text]
    evidence_items = []
    if cold_words: evidence_items.append(f"寒象线索：{'、'.join(cold_words)}")
    if heat_words: evidence_items.append(f"热象线索：{'、'.join(heat_words)}")
    present_dimensions = [name for name, words in DIMENSIONS.items() if any(word in text for word in words)]
    missing = [name for name in DIMENSIONS if name not in present_dimensions]
    if cold_words and not heat_words: syndrome = "表寒或里寒倾向（需医师复核）"
    elif heat_words and not cold_words: syndrome = "热证倾向（需医师复核）"
    elif cold_words and heat_words: syndrome = "寒热线索并见，需进一步鉴别"
    else: syndrome = "信息不足，暂无法形成稳定证候倾向"
    confidence = round(min(.85, len(present_dimensions) / len(DIMENSIONS) * .85), 2)
    evidence = "；".join(evidence_items) if evidence_items else "当前问答未形成可交叉验证的证候线索"
    counter = f"缺失信息：{'、'.join(missing) if missing else '无'}；证据充足度：{confidence:.0%}；反证：需结合舌象、脉象、既往史与面诊复核。"
    return {"syndrome": syndrome, "evidence": evidence, "counterevidence": counter}

def structure_report(evidence: str, counterevidence: str) -> dict:
    evidence_items = [item for item in evidence.split("；") if item]
    missing_items, confidence = [], 0
    for part in counterevidence.split("；"):
        if part.startswith("缺失信息："):
            value = part.removeprefix("缺失信息：")
            missing_items = [] if value == "无" else value.split("、")
        if part.startswith("证据充足度："):
            try: confidence = int(part.removeprefix("证据充足度：").rstrip("%"))
            except ValueError: confidence = 0
    return {"evidence_items": evidence_items, "missing_items": missing_items, "evidence_completeness": confidence}
