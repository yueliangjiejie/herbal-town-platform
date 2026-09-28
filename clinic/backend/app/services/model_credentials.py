"""管理员托管的全站 NPC 模型凭证与 OpenAI 兼容调用。"""

from __future__ import annotations

import base64
from datetime import datetime
import hashlib
import os
import re
import time
import uuid
from typing import Any

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services import model_usage
from app.models import TownModelCredential, TownModelCredentialAudit


PROVIDER_CATALOG: dict[str, dict[str, Any]] = {
    "tencent-token-plan": {
        "label": "腾讯云 Token Plan / 通用 Token Plan（个人版）",
        "url": "https://api.lkeap.cloud.tencent.com/plan/v3/chat/completions",
        "models": [
            ("tc-code-latest", "Auto（智能路由）"),
            ("deepseek-v4-flash-202605", "DeepSeek-V4-Flash 原厂直供"),
            ("deepseek-v4-pro-202606", "DeepSeek-V4-Pro 原厂直供"),
            ("minimax-m2.7", "MiniMax-M2.7"),
            ("glm-5", "GLM-5"),
            ("glm-5.1", "GLM-5.1"),
            ("glm-5.3-flash", "GLM-5.3-Flash"),
            ("kimi-k2.7-code", "Kimi K2.7 Code"),
            ("kimi-k3", "Kimi K3"),
            ("hy3", "Hy3"),
            ("hy4-preview", "Hy4 preview"),
        ],
        "key_pattern": re.compile(r"^sk-tp-[A-Za-z0-9_-]+$"),
        "docs": "https://cloud.tencent.com/document/product/1823/130060",
    },
    "opencode-zen": {
        "label": "OpenCode Zen（免费模型池）",
        "url": "https://opencode.ai/zen/v1/chat/completions",
        "models": [
            ("deepseek-v4-flash-free", "DeepSeek V4 Flash 免费档"),
            ("mimo-v2.5-free", "MiMo v2.5 免费档"),
            ("nemotron-3.5-lightning-free", "Nemotron 3.5 Lightning 免费档"),
        ],
        "docs": "https://opencode.ai/docs/zen/",
    },
    "tokendance": {
        "label": "TokenDance 聚合网关",
        "url": "https://tokendance.space/gateway/v1/chat/completions",
        "models": [
            ("glm-4.5-air", "GLM-4.5-Air"),
            ("qwen3.5-flash", "Qwen3.5-Flash"),
            ("step-3.5-flash", "Step-3.5-Flash"),
            ("seed-2.0-mini", "Seed-2.0-Mini"),
            ("deepseek-chat-v3-0324", "DeepSeek V3"),
        ],
        "docs": "https://tokendance.space/",
    },
    "zhipu": {
        "label": "智谱 BigModel",
        "url": "https://open.bigmodel.cn/api/coding/paas/v4/chat/completions",
        "models": [("glm-4.7-flash", "GLM-4.7-Flash"), ("glm-5.3-flash", "GLM-5.3-Flash")],
        "docs": "https://open.bigmodel.cn/dev/api/normal-model/glm-4",
    },
    "deepseek": {
        "label": "DeepSeek 官方 API",
        "url": "https://api.deepseek.com/v1/chat/completions",
        "models": [
            ("deepseek-chat", "DeepSeek Chat"),
            ("deepseek-v4-flash", "DeepSeek V4 Flash"),
        ],
        "docs": "https://api-docs.deepseek.com/",
    },
}


class ModelCredentialError(RuntimeError):
    def __init__(self, category: str, public_message: str):
        super().__init__(public_message)
        self.category = category
        self.public_message = public_message


def _master_key() -> bytes:
    value = settings.model_secret_master_key.strip()
    if value:
        try:
            raw = bytes.fromhex(value)
        except ValueError as exc:
            raise ModelCredentialError("server_config", "服务端密钥保护配置格式错误") from exc
        if len(raw) != 32:
            raise ModelCredentialError("server_config", "服务端密钥保护配置长度错误")
        return raw
    if settings.environment.lower() in {"production", "prod"}:
        raise ModelCredentialError("server_config", "生产环境尚未配置密钥保护主密钥")
    return hashlib.sha256(f"dev-model-vault:{settings.jwt_secret}".encode()).digest()


def _associated_data(provider: str) -> bytes:
    return f"herbal-town:model-credential:{provider}:v1".encode()


def encrypt_api_key(provider: str, api_key: str) -> tuple[str, str]:
    nonce = os.urandom(12)
    ciphertext = AESGCM(_master_key()).encrypt(nonce, api_key.encode(), _associated_data(provider))
    return base64.b64encode(ciphertext).decode(), base64.b64encode(nonce).decode()


def decrypt_api_key(credential: TownModelCredential) -> str:
    try:
        plaintext = AESGCM(_master_key()).decrypt(
            base64.b64decode(credential.secret_nonce),
            base64.b64decode(credential.secret_ciphertext),
            _associated_data(credential.provider),
        )
        return plaintext.decode()
    except Exception as exc:
        raise ModelCredentialError("decrypt_failed", "已保存的模型凭证无法解密，请重新配置") from exc


def validate_selection(provider: str, model: str, api_key: str | None = None) -> dict[str, Any]:
    config = PROVIDER_CATALOG.get(provider)
    if not config:
        raise ModelCredentialError("unsupported_provider", "不支持该模型供应商")
    allowed_models = {item[0] for item in config["models"]}
    if model not in allowed_models:
        raise ModelCredentialError("unsupported_model", "模型不在该供应商的允许列表中")
    if api_key is not None:
        if any(character.isspace() for character in api_key):
            raise ModelCredentialError("invalid_key", "API Key 格式不正确")
        pattern = config.get("key_pattern")
        if pattern and not pattern.fullmatch(api_key):
            raise ModelCredentialError("invalid_key", "API Key 格式与所选供应商不匹配")
    return config


def _request_completion(provider: str, model: str, api_key: str, messages: list[dict[str, str]], max_tokens: int, base_url: str | None = None, *, scenario: str = "diagnostic") -> tuple[str, int]:
    config = validate_selection(provider, model, api_key)
    endpoint = (base_url or "").strip() or config["url"]
    # glm-5.3 系列为常思考模型：思考本身消耗 token 预算，上限过小会导致正文为空
    if model.startswith("glm-5.3"):
        max_tokens = max(max_tokens, 2048)
    started = time.monotonic()
    # 思考模型（glm-5.3 系列）推理时间明显更长，放宽超时并允许一次重试
    timeout_seconds = 90.0 if model.startswith("glm-5.3") else 20.0
    payload = {
        "model": model, "messages": messages, "stream": False, "max_tokens": max_tokens,
        **({"thinking": {"type": "enabled"}} if model.startswith("glm-5.3") else {}),
    }
    response = None
    for attempt in range(2):
        try:
            call_id = model_usage.reserve(scenario, provider, model,
                max_tokens + sum(len(item.get("content", "").encode("utf-8")) + 32 for item in messages) + 1000)
        except model_usage.UsageLimitError as exc:
            raise ModelCredentialError(str(exc), "模型调用已达当前限额，请稍后重试") from exc
        attempt_started = time.monotonic()
        try:
            with httpx.Client(timeout=timeout_seconds, trust_env=False) as client:
                response = client.post(
                    endpoint,
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json=payload,
                )
            try:
                usage = response.json().get("usage", {})
                tokens = usage.get("total_tokens")
            except (ValueError, TypeError, AttributeError):
                tokens = None
            model_usage.finish(call_id, f"http_{response.status_code}", tokens,
                               round((time.monotonic() - attempt_started) * 1000))
            if response.status_code == 429 and attempt == 0:
                time.sleep(2)
                continue
            break
        except httpx.TimeoutException as exc:
            model_usage.finish(call_id, "timeout", None, round((time.monotonic() - attempt_started) * 1000))
            if attempt == 1:
                raise ModelCredentialError("timeout", "模型服务响应超时") from exc
            time.sleep(2)
        except httpx.HTTPError as exc:
            model_usage.finish(call_id, "network", None, round((time.monotonic() - attempt_started) * 1000))
            raise ModelCredentialError("network", "无法连接模型服务") from exc
    latency_ms = round((time.monotonic() - started) * 1000)
    if response.status_code == 401:
        raise ModelCredentialError("authentication", "API Key 无效或已失效")
    if response.status_code in {402, 403}:
        raise ModelCredentialError("account", "模型账户不可用或无权调用该模型")
    if response.status_code == 429:
        raise ModelCredentialError("rate_limit", "模型请求受限，请稍后重试")
    if response.status_code >= 500:
        raise ModelCredentialError("provider", "模型服务暂时不可用")
    if not response.is_success:
        raise ModelCredentialError("request", "模型服务拒绝了请求，请核对模型与套餐")
    try:
        content = response.json()["choices"][0]["message"]["content"].strip()
    except (ValueError, KeyError, IndexError, AttributeError) as exc:
        raise ModelCredentialError("response", "模型服务返回格式异常") from exc
    if not content:
        raise ModelCredentialError("response", "模型服务没有返回有效内容")
    return content, latency_ms


def test_connection(provider: str, model: str, api_key: str, base_url: str | None = None) -> dict[str, Any]:
    _, latency_ms = _request_completion(
        provider,
        model,
        api_key,
        [{"role": "user", "content": "仅回复：连接成功"}],
        8,
        base_url,
    )
    return {"ok": True, "provider": provider, "model": model, "latency_ms": latency_ms}


def audit(db: Session, action: str, provider: str, model: str, actor_id: int, result: str, detail: str = "") -> None:
    db.add(TownModelCredentialAudit(
        action=action, provider=provider, model=model, actor_id=actor_id,
        result=result, detail=detail[:160],
    ))


def save_credential(db: Session, provider: str, model: str, api_key: str, actor_id: int, base_url: str | None = None) -> TownModelCredential:
    validate_selection(provider, model, api_key)
    ciphertext, nonce = encrypt_api_key(provider, api_key)
    now = datetime.utcnow()
    existing = db.scalar(select(TownModelCredential).where(TownModelCredential.provider == provider))
    previous = db.scalar(select(TownModelCredential).where(TownModelCredential.is_active == 1))
    switch_id = uuid.uuid4().hex[:12]
    audit(db, "switch_from", previous.provider if previous else "none", previous.model if previous else "",
          actor_id, "success", f"switch:{switch_id}")
    db.execute(update(TownModelCredential).values(is_active=0))
    if existing:
        existing.model = model
        existing.base_url = (base_url or "").strip() or None
        existing.secret_ciphertext = ciphertext
        existing.secret_nonce = nonce
        existing.secret_last_four = api_key[-4:]
        existing.is_active = 1
        existing.validation_status = "validated"
        existing.validated_at = now
        existing.updated_by = actor_id
        credential = existing
        action = "replace"
    else:
        credential = TownModelCredential(
            provider=provider, model=model, secret_ciphertext=ciphertext, secret_nonce=nonce,
            secret_last_four=api_key[-4:], is_active=1, validation_status="validated",
            validated_at=now, created_by=actor_id, updated_by=actor_id,
        )
        db.add(credential)
        action = "create"
    audit(db, action, provider, model, actor_id, "success")
    audit(db, "switch", provider, model, actor_id, "success", f"switch:{switch_id};reason:保存并应用模型配置")
    db.commit()
    db.refresh(credential)
    return credential


def activate_credential(db: Session, provider: str, model: str, actor_id: int, reason: str) -> TownModelCredential:
    validate_selection(provider, model)
    credential = db.scalar(select(TownModelCredential).where(TownModelCredential.provider == provider))
    if not credential:
        raise ModelCredentialError("missing_key", "该供应商尚未配置 API Key")
    previous = db.scalar(select(TownModelCredential).where(TownModelCredential.is_active == 1))
    switch_id = uuid.uuid4().hex[:12]
    audit(db, "switch_from", previous.provider if previous else "none", previous.model if previous else "",
          actor_id, "success", f"switch:{switch_id}")
    db.execute(update(TownModelCredential).values(is_active=0))
    credential.model = model
    credential.is_active = 1
    credential.updated_by = actor_id
    audit(db, "switch", provider, model, actor_id, "success", f"switch:{switch_id};reason:{reason.strip()}")
    db.commit()
    db.refresh(credential)
    return credential


def delete_credential(db: Session, provider: str, actor_id: int) -> None:
    credential = db.scalar(select(TownModelCredential).where(TownModelCredential.provider == provider))
    if not credential:
        raise ModelCredentialError("not_found", "未找到该供应商的模型配置")
    model = credential.model
    db.delete(credential)
    audit(db, "delete", provider, model, actor_id, "success")
    db.commit()


def model_settings_state(db: Session) -> dict[str, Any]:
    credentials = db.scalars(select(TownModelCredential).order_by(TownModelCredential.provider)).all()
    active = next((item for item in credentials if item.is_active), None)
    audits = db.scalars(select(TownModelCredentialAudit).order_by(TownModelCredentialAudit.id.desc()).limit(20)).all()
    return {
        "effective": {"provider": active.provider, "model": active.model} if active else None,
        "providers": [
            {
                "id": provider,
                "label": config["label"],
                "models": [{"id": model_id, "label": label} for model_id, label in config["models"]],
                "docs": config["docs"],
                "url": config["url"],
            }
            for provider, config in PROVIDER_CATALOG.items()
        ],
        "credentials": [
            {
                "provider": item.provider,
                "model": item.model,
                "last_four": item.secret_last_four,
                "active": bool(item.is_active),
                "validation_status": item.validation_status,
                "validated_at": item.validated_at.isoformat(),
                "updated_at": item.updated_at.isoformat(),
            }
            for item in credentials
        ],
        "audits": [
            {
                "action": item.action,
                "provider": item.provider,
                "model": item.model,
                "actor_id": item.actor_id,
                "result": item.result,
                "detail": item.detail,
                "created_at": item.created_at.isoformat(),
            }
            for item in audits
        ],
    }


def active_completion(db: Session, messages: list[dict[str, str]], max_tokens: int = 350, *, scenario: str = "human_npc") -> tuple[str, dict[str, Any]]:
    credential = db.scalar(select(TownModelCredential).where(TownModelCredential.is_active == 1))
    if not credential:
        raise ModelCredentialError("missing_key", "管理员尚未配置生产模型")
    api_key = decrypt_api_key(credential)
    content, latency_ms = _request_completion(
        credential.provider, credential.model, api_key, messages, max_tokens,
        getattr(credential, "base_url", None), scenario=scenario,
    )
    return content, {"provider": credential.provider, "model": credential.model, "latency_ms": latency_ms}
