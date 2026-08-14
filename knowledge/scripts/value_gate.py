"""知识结构化准入门禁的无副作用判定函数。

夜间 Agent 可把来源摘要归一化为这些布尔字段后调用；不满足任何条件时只记日志。
"""

from __future__ import annotations

from typing import Any


VALUE_FIELDS = (
    "important_concept",
    "reusable_method",
    "typical_case",
    "common_tool",
    "future_reuse",
)


def assess_structured_value(record: dict[str, Any]) -> dict[str, Any]:
    """返回是否值得进入结构化层，以及可审计的判定依据。"""
    matched = [field for field in VALUE_FIELDS if record.get(field) is True]
    if matched:
        return {"decision": "structure", "matched": matched, "reason": "满足至少一项可复用价值标准"}
    return {
        "decision": "log_only",
        "matched": [],
        "reason": "未发现重要概念、可复用方法、典型案例、常用工具或明确再加工价值",
    }
