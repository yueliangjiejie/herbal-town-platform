STATIC_RULES = [
    ("甘草", "甘遂", "critical", "属十八反范畴，不应自行合用。", "中药配伍禁忌知识库"),
    ("乌头", "半夏", "critical", "属十八反范畴，须专业医师严格审核。", "中药配伍禁忌知识库"),
    ("藜芦", "人参", "high", "属十八反范畴，建议停止自行配伍。", "中药配伍禁忌知识库"),
    ("甘草", "大戟", "critical", "属十八反范畴，不应自行合用。", "中药配伍禁忌知识库"),
    ("甘草", "海藻", "critical", "属十八反范畴，不应自行合用。", "中药配伍禁忌知识库"),
    ("甘草", "芫花", "critical", "属十八反范畴，不应自行合用。", "中药配伍禁忌知识库"),
    ("乌头", "瓜蒌", "critical", "属十八反范畴，须由专业人员复核。", "中药配伍禁忌知识库"),
    ("乌头", "贝母", "critical", "属十八反范畴，须由专业人员复核。", "中药配伍禁忌知识库"),
    ("藜芦", "沙参", "high", "属十八反范畴，建议停止自行配伍。", "中药配伍禁忌知识库"),
    ("藜芦", "丹参", "high", "属十八反范畴，建议停止自行配伍。", "中药配伍禁忌知识库"),
    ("藜芦", "苦参", "high", "属十八反范畴，建议停止自行配伍。", "中药配伍禁忌知识库"),
    ("硝石", "三棱", "high", "属传统十九畏记载，需专业审核。", "中药配伍禁忌知识库"),
    ("肉桂", "赤石脂", "high", "属传统十九畏记载，需专业审核。", "中药配伍禁忌知识库"),
]

def check(herbs: list[str], pregnant: bool, allergies: list[str]) -> dict:
    normalized = set(herbs)
    risks = []
    for a, b, severity, message, source in STATIC_RULES:
        if a in normalized and b in normalized:
            risks.append({"type": "配伍禁忌", "subjects": [a, b], "severity": severity, "message": message, "source": source})
    for herb in normalized.intersection(allergies):
        risks.append({"type": "过敏", "subjects": [herb], "severity": "critical", "message": f"档案记录对{herb}过敏，请立即停止自行使用。", "source": "用户健康档案"})
    if pregnant and normalized:
        risks.append({"type": "特殊人群", "subjects": sorted(normalized), "severity": "high", "message": "孕期用药需由执业医师当面评估，本系统不提供自行用药结论。", "source": "系统安全边界"})
    return {"safe": not risks, "risk_count": len(risks), "risks": risks, "notice": "校验结果仅覆盖已收录规则，不代表未命中即安全。"}
