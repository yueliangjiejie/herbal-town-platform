TYPES = {
    "qi_deficiency": "气虚质", "yang_deficiency": "阳虚质", "yin_deficiency": "阴虚质",
    "phlegm_dampness": "痰湿质", "damp_heat": "湿热质", "blood_stasis": "血瘀质",
    "qi_stagnation": "气郁质", "special": "特禀质", "balanced": "平和质",
}
QUESTIONS = [
    {"id": "qi_deficiency", "text": "您容易疲乏、气短或说话无力吗？"},
    {"id": "yang_deficiency", "text": "您平时怕冷、手脚发凉吗？"},
    {"id": "yin_deficiency", "text": "您容易手足心热、口燥咽干吗？"},
    {"id": "phlegm_dampness", "text": "您感到身体沉重或腹部肥满松软吗？"},
    {"id": "damp_heat", "text": "您容易面部油腻、口苦或大便黏滞吗？"},
    {"id": "blood_stasis", "text": "您容易出现固定位置刺痛或不明原因淤青吗？"},
    {"id": "qi_stagnation", "text": "您常感到闷闷不乐或紧张焦虑吗？"},
    {"id": "special", "text": "您容易过敏、鼻塞或起风团吗？"},
    {"id": "balanced", "text": "您通常精力充沛、饮食睡眠良好吗？"},
]

def assess(answers: dict[str, int]) -> dict:
    scores = {key: max(0, min(100, int(value) * 20)) for key, value in answers.items() if key in TYPES}
    missing = [key for key in TYPES if key not in scores]
    if len(scores) < 5:
        return {"status": "insufficient", "scores": {TYPES[k]: scores.get(k, 0) for k in TYPES}, "primary_type": None,
                "secondary_types": [], "missing_items": missing, "interpretation": "至少完成 5 项后才能生成体质倾向。"}
    primary_key = max(scores, key=scores.get)
    secondary = [TYPES[k] for k, v in scores.items() if k != primary_key and v >= 60]
    return {"status": "complete", "scores": {TYPES[k]: scores.get(k, 0) for k in TYPES}, "primary_type": TYPES[primary_key], "secondary_types": secondary,
            "missing_items": missing, "interpretation": "结果为体质倾向筛查，不等同于疾病诊断。"}
