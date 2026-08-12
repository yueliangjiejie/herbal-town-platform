from datetime import datetime

from app.routers.town import _load_solar_terms, _solar_term
from app.services.npc_guard import (
    build_degraded_response,
    check_scene_authority,
    format_response_with_sources,
    precheck_risk,
)


def test_risk_precheck_detects_emergency_but_respects_negation():
    assert precheck_risk("突然胸痛并呼吸困难")["risk_type"] == "critical"
    assert precheck_risk("没有胸痛，无呼吸困难")["has_risk"] is False
    assert precheck_risk("否认明显过敏，也没有荨麻疹")["has_risk"] is False


def test_scene_authority_and_evidence_fallback_are_explicit():
    assert check_scene_authority("clinic")["authorized"] is False
    assert check_scene_authority("herb-garden", "case")["authorized"] is False
    empty = format_response_with_sources([], "百草园")
    assert empty["items"] == []
    assert "不会" in empty["notice"]
    assert build_degraded_response("no_model")["degraded"] is True


def test_2026_solar_terms_use_reviewed_utc8_calendar_dates():
    terms = _load_solar_terms(2026)
    assert len(terms) == 24
    assert (2, 18, "雨水") in terms
    assert (4, 5, "清明") in terms
    assert (7, 23, "大暑") in terms
    assert (12, 22, "冬至") in terms
    assert _solar_term(datetime(2026, 1, 1)) == "冬至"
    assert _solar_term(datetime(2026, 2, 17, 23, 59)) == "立春"
    assert _solar_term(datetime(2026, 2, 18)) == "雨水"
