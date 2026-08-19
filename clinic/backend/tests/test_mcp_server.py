"""MCP Streamable HTTP 端点测试：初始化握手、工具列表、工具调用与安全边界。"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _rpc(method, params=None, req_id=1):
    body = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        body["params"] = params
    return client.post("/api/mcp", json=body)


def test_mcp_initialize_handshake():
    resp = _rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "0"}})
    assert resp.status_code == 200
    data = resp.json()
    assert data["jsonrpc"] == "2.0" and data["id"] == 1
    assert data["result"]["protocolVersion"] == "2025-06-18"
    assert data["result"]["serverInfo"]["name"] == "herbal-town-knowledge"
    assert "tools" in data["result"]["capabilities"]


def test_mcp_initialize_rejects_unknown_protocol_gracefully():
    resp = _rpc("initialize", {"protocolVersion": "1999-01-01"})
    assert resp.status_code == 200
    assert resp.json()["result"]["protocolVersion"] == "2025-06-18"


def test_mcp_tools_list_exposes_single_readonly_tool():
    resp = _rpc("tools/list")
    assert resp.status_code == 200
    tools = resp.json()["result"]["tools"]
    assert [t["name"] for t in tools] == ["tcm_knowledge_cards"]
    assert tools[0]["inputSchema"]["type"] == "object"


def test_mcp_tools_call_filters_and_includes_safety_notice():
    resp = _rpc("tools/call", {"name": "tcm_knowledge_cards", "arguments": {"query": "桂枝"}})
    assert resp.status_code == 200
    result = resp.json()["result"]
    assert result["isError"] is False
    text = result["content"][0]["text"]
    assert "桂枝" in text
    assert "不构成诊断" in text


def test_mcp_tools_call_unknown_tool_is_error():
    resp = _rpc("tools/call", {"name": "nope", "arguments": {}})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == -32602


def test_mcp_notification_returns_202():
    resp = client.post("/api/mcp", json={"jsonrpc": "2.0", "method": "notifications/initialized"})
    assert resp.status_code == 202


def test_mcp_get_not_allowed():
    resp = client.get("/api/mcp")
    assert resp.status_code == 405
