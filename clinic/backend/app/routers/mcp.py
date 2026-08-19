"""MCP（Model Context Protocol）Streamable HTTP 最小服务端。

按 SEP-1649 发布 Server Card（/.well-known/mcp/server-card.json，由网关静态提供），
本路由提供真实的 /api/mcp 端点：JSON-RPC 2.0 单请求模式、无会话状态。
仅暴露只读的文化知识检索工具，输出不构成诊断、处方或个体化用药建议。
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response

from app.routers.town import APPROVED_KNOWLEDGE

PROTOCOL_VERSION = "2025-06-18"
SUPPORTED_PROTOCOLS = {"2025-03-26", "2025-06-18"}
SAFETY_NOTICE = "知识卡来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。"

TOOLS = [
    {
        "name": "tcm_knowledge_cards",
        "title": "经方知识卡检索",
        "description": "检索已审核的经方知识卡（桂枝、生姜炮制、节气食养、十八反、经方条文阅读方法）。可选 query 关键词过滤标题与摘要；未命中时明确返回无结果，不猜测。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "可选关键词，匹配标题或摘要"},
            },
            "additionalProperties": False,
        },
    }
]

router = APIRouter(prefix="/api", tags=["mcp"])


def _rpc_result(req_id, result):
    return JSONResponse({"jsonrpc": "2.0", "id": req_id, "result": result})


def _rpc_error(req_id, code, message):
    return JSONResponse({"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}, status_code=400)


def _call_knowledge_cards(arguments: dict) -> dict:
    query = str(arguments.get("query") or "").strip().lower()
    cards = [
        {"id": c["id"], "type": c.get("type"), "title": c["title"], "summary": c["summary"], "source": c.get("source", "")}
        for c in APPROVED_KNOWLEDGE
    ]
    matched = [
        c for c in cards
        if not query or query in c["title"].lower() or query in c["summary"].lower()
    ]
    if matched:
        lines = [f"- {c['title']}（{c['id']}）：{c['summary']} 来源：{c['source']}" for c in matched]
        text = "已审核知识卡 " + str(len(matched)) + " 张：\n" + "\n".join(lines)
    else:
        text = "未找到匹配「" + query + "」的已审核知识卡。不使用模型常识补全。"
    text += "\n\n" + SAFETY_NOTICE
    return {"content": [{"type": "text", "text": text}], "isError": False}


@router.get("/mcp")
def mcp_get():
    return Response(status_code=405, headers={"Allow": "POST"})


@router.post("/mcp")
async def mcp_post(request: Request):
    try:
        message = await request.json()
    except Exception:
        return _rpc_error(None, -32700, "Parse error")

    method = message.get("method")
    req_id = message.get("id")
    params = message.get("params") or {}

    if req_id is None:
        return Response(status_code=202)

    if method == "initialize":
        requested = params.get("protocolVersion")
        version = requested if requested in SUPPORTED_PROTOCOLS else PROTOCOL_VERSION
        return _rpc_result(req_id, {
            "protocolVersion": version,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": "herbal-town-knowledge", "version": "1.0.0"},
            "instructions": "本草药膳小镇只读知识检索。" + SAFETY_NOTICE,
        })
    if method == "ping":
        return _rpc_result(req_id, {})
    if method == "tools/list":
        return _rpc_result(req_id, {"tools": TOOLS})
    if method == "tools/call":
        name = params.get("name")
        if name != "tcm_knowledge_cards":
            return _rpc_error(req_id, -32602, f"Unknown tool: {name}")
        result = _call_knowledge_cards(params.get("arguments") or {})
        return _rpc_result(req_id, result)
    return _rpc_error(req_id, -32601, f"Method not found: {method}")
