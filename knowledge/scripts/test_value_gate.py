from value_gate import assess_structured_value


def test_reusable_method_enters_structured_layer():
    result = assess_structured_value({"reusable_method": True})
    assert result["decision"] == "structure"
    assert result["matched"] == ["reusable_method"]


def test_low_value_content_is_log_only():
    result = assess_structured_value({"summary": "一次性闲聊"})
    assert result["decision"] == "log_only"
    assert result["matched"] == []
