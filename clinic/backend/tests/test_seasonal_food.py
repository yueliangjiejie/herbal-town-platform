"""节气食养卡门禁测试：未签核卡不得出现在任何公开出口；编译脚本执行双重签核规则。"""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient

from app.main import app
from app.services.seasonal_food import APPROVED_SEASONAL_FOOD_CARDS, seasonal_card_for_term
from app.routers.town import APPROVED_KNOWLEDGE

client = TestClient(app)

ROOT = Path(__file__).resolve().parents[3]
CATALOG_PATH = ROOT / "knowledge/catalog/seasonal_food_24_terms.json"
DECISIONS_PATH = ROOT / "knowledge/catalog/seasonal_food_review_decisions.json"
COMPILE_SCRIPT = ROOT / "scripts/compile_seasonal_food_cards.py"


def test_public_solar_term_contract_and_gate():
    response = client.get("/api/town/public/solar-term")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["solar_term"]
    assert data["timezone"] == "Asia/Shanghai"
    assert "seasonal_card" in data and "seasonal_notice" in data
    card = data["seasonal_card"]
    if card is not None:
        # 出现在公开出口的节气食养卡必须带人工签核标记
        assert card["review_status"] == "approved"
        assert card["id"] in {item["id"] for item in APPROVED_SEASONAL_FOOD_CARDS} or card["page_url"].endswith(
            f"/town/knowledge/{card['id']}/"
        )
    else:
        # 可解释降级：无已审核卡时给出去向说明，而不是空转或补造内容
        assert "审核" in data["seasonal_notice"]


def test_pending_seasonal_cards_never_reach_builtin_knowledge():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    builtin_titles = {str(item.get("title", "")) for item in APPROVED_KNOWLEDGE}
    builtin_ids = {str(item.get("id", "")) for item in APPROVED_KNOWLEDGE}
    for card in catalog["cards"]:
        if card.get("status") != "approved":
            continue
        # 运行时 approved 卡必须有人工签名，且已并入内置已审核知识
        assert card.get("reviewed_by") and card.get("reviewed_at")
    # 服务层过滤后的卡必须是内置已审核知识的子集
    for card in APPROVED_SEASONAL_FOOD_CARDS:
        assert card["id"] in builtin_ids or card["title"] in builtin_titles
    # 未签核（pending_review）卡不得以任何形式进入运行时
    pending_ids = {card["id"] for card in catalog["cards"] if card.get("status") == "pending_review"}
    exposed_ids = {card.get("id") for card in APPROVED_SEASONAL_FOOD_CARDS}
    assert not (pending_ids & exposed_ids)


def test_seasonal_card_for_term_returns_none_for_unapproved():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    approved_terms = {card["term"] for card in APPROVED_SEASONAL_FOOD_CARDS}
    pending_terms = {card["term"] for card in catalog["cards"] if card["status"] == "pending_review"}
    for term in pending_terms - approved_terms:
        assert seasonal_card_for_term(term) is None


def _run_compile(tmp: Path, decisions: list[dict]) -> tuple[int, Path]:
    out = tmp / "runtime_cards.json"
    result = subprocess.run(
        [sys.executable, str(COMPILE_SCRIPT), "--cards", str(CATALOG_PATH),
         "--decisions", str(tmp / "decisions.json"), "--out", str(out)],
        capture_output=True, text=True,
    )
    return result.returncode, out


def test_compile_rejects_single_role_signoff(tmp_path=None):
    """只有 doctor 单签时必须拒绝编译（缺 operator/admin 事实核对）。"""
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "decisions.json").write_text(json.dumps({
            "decisions": [
                {"card_id": "seasonal-qiufen", "decision": "approve", "role": "doctor",
                 "reviewed_by": "张医师", "reviewed_at": "2026-09-24", "comment": ""},
            ]
        }, ensure_ascii=False), encoding="utf-8")
        code, out = _run_compile(tmp, [])
        assert code != 0
        assert not out.exists()


def test_compile_accepts_dual_signoff_and_blocks_pending():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "decisions.json").write_text(json.dumps({
            "decisions": [
                {"card_id": "seasonal-qiufen", "decision": "approve", "role": "doctor",
                 "reviewed_by": "张医师", "reviewed_at": "2026-09-24", "comment": "食材与提示边界合适"},
                {"card_id": "seasonal-qiufen", "decision": "approve", "role": "operator",
                 "reviewed_by": "李运营", "reviewed_at": "2026-09-24", "comment": "来源与文案核对"},
            ]
        }, ensure_ascii=False), encoding="utf-8")
        code, out = _run_compile(tmp, [])
        assert code == 0, "双签核应当通过"
        payload = json.loads(out.read_text(encoding="utf-8"))
        assert payload["approved_count"] == 1
        card = payload["cards"][0]
        assert card["term"] == "秋分" and card["status"] == "approved"
        assert "张医师" in card["reviewed_by"] and "李运营" in card["reviewed_by"]
        # 未签核的其余 23 张卡一张都不允许出现
        assert len(payload["cards"]) == 1


def test_compile_rejects_future_review_date():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "decisions.json").write_text(json.dumps({
            "decisions": [
                {"card_id": "seasonal-qiufen", "decision": "approve", "role": "doctor",
                 "reviewed_by": "张医师", "reviewed_at": "2999-01-01", "comment": ""},
                {"card_id": "seasonal-qiufen", "decision": "approve", "role": "operator",
                 "reviewed_by": "李运营", "reviewed_at": "2026-09-24", "comment": ""},
            ]
        }, ensure_ascii=False), encoding="utf-8")
        code, out = _run_compile(tmp, [])
        assert code != 0
        assert not out.exists()
