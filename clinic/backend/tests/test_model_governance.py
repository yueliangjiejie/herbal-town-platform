import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_db
from app.models import TownModelCredential, TownModelCredentialAudit
from app.routers import town
from app.services import model_credentials as credentials, model_usage as usage

@pytest.fixture(autouse=True)
def isolated_usage(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'model_usage_path', str(tmp_path / 'usage.sqlite3'))
    monkeypatch.setattr(settings, 'model_requests_per_minute', 30)
    monkeypatch.setattr(settings, 'npc_daily_token_budget', 0)


def test_unknown_usage_and_scenarios_are_distinct():
    first = usage.reserve('human_npc', 'test', 'test', 500)
    usage.finish(first, 'http_200', 23, 10)
    second = usage.reserve('diagnostic', 'test', 'test', 100)
    usage.finish(second, 'timeout', None, 20)
    usage.record_template()
    result = usage.summary()['scenarios']
    assert result['human_npc']['reported_tokens'] == 23
    assert result['diagnostic']['unknown_usage_requests'] == 1
    assert result['npc_npc']['requests'] == 0
    assert result['npc_npc']['templates'] == 1
    assert result['knowledge_compile']['requests'] == 0


def test_atomic_rate_reservations_across_workers(monkeypatch):
    monkeypatch.setattr(settings, 'model_requests_per_minute', 3)
    usage.summary()
    def reserve(_):
        try:
            usage.reserve('human_npc', 'test', 'test', 50)
            return True
        except usage.UsageLimitError:
            return False
    with ThreadPoolExecutor(max_workers=8) as workers:
        assert sum(workers.map(reserve, range(8))) == 3


def test_npc_budget_reserves_unknown_usage(monkeypatch):
    with pytest.raises(usage.UsageLimitError):
        usage.reserve('npc_npc', 'test', 'test', 1)
    monkeypatch.setattr(settings, 'npc_daily_token_budget', 100)
    first = usage.reserve('npc_npc', 'test', 'test', 80)
    usage.finish(first, 'timeout', None, 20)
    with pytest.raises(usage.UsageLimitError):
        usage.reserve('npc_npc', 'test', 'test', 21)


def test_switch_audit_captures_old_new_actor_reason(monkeypatch):
    engine = create_engine('sqlite:///:memory:')
    TownModelCredential.__table__.create(engine)
    TownModelCredentialAudit.__table__.create(engine)
    monkeypatch.setattr(credentials, 'validate_selection', lambda *a: {})
    with Session(engine) as db:
        for provider, model, active in [('first', 'old-model', 1), ('second', 'new-model', 0)]:
            db.add(TownModelCredential(provider=provider, model=model, secret_ciphertext='fake', secret_nonce='fake',
                   secret_last_four='fake', is_active=active, validated_at=datetime.now(), created_by=1, updated_by=1))
        db.commit()
        credentials.activate_credential(db, 'second', 'new-model', 1, '测试切换原因')
        rows = db.scalars(select(TownModelCredentialAudit).order_by(TownModelCredentialAudit.id)).all()
        assert [(r.action, r.model, r.actor_id) for r in rows] == [('switch_from', 'old-model', 1), ('switch', 'new-model', 1)]
        assert rows[0].detail == rows[1].detail.split(';')[0]
        assert '测试切换原因' in rows[1].detail
    engine.dispose()


def test_unauthorized_model_routes_are_forbidden():
    app = FastAPI()
    app.include_router(town.router)
    app.dependency_overrides[get_db] = lambda: None
    client = TestClient(app)
    assert client.get('/api/town/admin/model-settings').status_code == 403
    assert client.get('/api/town/admin/model-usage').status_code == 403
    assert client.post('/api/town/npc-readiness').status_code == 403


def test_diagnostic_token_is_purpose_scoped(monkeypatch):
    from jose import jwt
    import time
    monkeypatch.setattr(settings, 'jwt_secret', 'synthetic-unit-test-signing-secret')
    monkeypatch.setattr(town, '_diagnose_npc', lambda db: {'ok': True})
    def token(payload):
        return SimpleNamespace(credentials=jwt.encode(payload, settings.jwt_secret, algorithm='HS256'))
    assert town.deployment_npc_readiness(token({'purpose': 'npc-readiness', 'exp': time.time() + 60}), None) == {'ok': True}
    for claims in [{'role': 'user', 'exp': time.time()+60}, {'purpose': 'npc-readiness', 'exp': time.time()+3600}]:
        with pytest.raises(Exception) as caught:
            town.deployment_npc_readiness(token(claims), None)
        assert caught.value.status_code == 403


@pytest.mark.parametrize('statuses,expected_requests,category', [([401],1,'authentication'),([402],1,'account'),([404],1,'request'),([429,200],2,None)])
def test_provider_retry_classification(monkeypatch, statuses, expected_requests, category):
    monkeypatch.setattr(credentials, 'validate_selection', lambda *a: {'url': 'https://unit.invalid'})
    monkeypatch.setattr(credentials.time, 'sleep', lambda _: None)
    calls = []
    class Client:
        def __init__(self, **kw): pass
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def post(self, *a, **kw):
            status = statuses[len(calls)]
            calls.append(status)
            return SimpleNamespace(status_code=status, is_success=status==200,
                json=lambda: {'choices':[{'message': {'content':'在线'}}], 'usage': {'total_tokens': 12}})
    monkeypatch.setattr(credentials.httpx, 'Client', Client)
    if category:
        with pytest.raises(credentials.ModelCredentialError) as caught:
            credentials._request_completion('test', 'test', 'synthetic-only', [], 10)
        assert caught.value.category == category
    else:
        assert credentials._request_completion('test', 'test', 'synthetic-only', [], 10)[0] == '在线'
    assert len(calls) == expected_requests
    assert usage.summary()['scenarios']['diagnostic']['requests'] == expected_requests


@pytest.mark.parametrize('mode,expected_exit,expected_calls', [('ready',0,1),('missing_key',1,1),('timeout_then_ready',0,2),('rate_limit_then_ready',0,2)])
def test_readiness_shell_uses_bounded_retry(tmp_path, mode, expected_exit, expected_calls):
    import os
    import subprocess
    from pathlib import Path
    bindir = tmp_path / 'bin'
    bindir.mkdir()
    curl = bindir / 'curl'
    curl.write_text('''#!/usr/bin/env python3
import json, os, pathlib, sys
sys.stdin.read()  # Consume diagnostic header without printing or saving it.
counter = pathlib.Path(os.environ['TEST_COUNTER'])
n = int(counter.read_text()) + 1 if counter.exists() else 1
counter.write_text(str(n))
mode = os.environ['TEST_MODE']
if mode == 'timeout_then_ready' and n == 1:
    print('000', end='')
    sys.exit(28)
output = sys.argv[sys.argv.index('--output') + 1]
reason = 'missing_key' if mode == 'missing_key' else ('rate_limit' if mode == 'rate_limit_then_ready' and n == 1 else 'model')
pathlib.Path(output).write_text(json.dumps({'data': {'model_generated': reason=='model', 'degraded': reason!='model', 'reason': reason, 'risk': None}}))
print('200', end='')
''')
    curl.chmod(0o755)
    sleep = bindir / 'sleep'
    sleep.write_text('#!/bin/sh\nexit 0\n')
    sleep.chmod(0o755)
    root = Path(__file__).resolve().parents[3]
    counter = tmp_path / 'count'
    env = {**os.environ, 'PATH': str(bindir)+os.pathsep+os.environ['PATH'], 'JWT_SECRET': 'synthetic-test-signing-key',
           'TEST_MODE': mode, 'TEST_COUNTER': str(counter)}
    result = subprocess.run(['bash', str(root/'deployment/verify-npc-readiness.sh'), 'https://unit.invalid'], env=env, capture_output=True, text=True)
    assert result.returncode == expected_exit, result.stderr
    assert int(counter.read_text()) == expected_calls
    assert 'synthetic-test-signing-key' not in result.stdout + result.stderr
    assert 'Bearer' not in result.stdout + result.stderr


def test_website_deploy_is_independent_of_npc_readiness():
    from pathlib import Path
    import yaml
    root = Path(__file__).resolve().parents[3]
    workflow = yaml.safe_load((root / '.github/workflows/deploy-production.yml').read_text())
    jobs = workflow['jobs']
    assert jobs['npc-readiness']['needs'] == 'deploy'
    assert not jobs['npc-readiness'].get('continue-on-error', False)
    for name in ['build', 'backend', 'convex', 'deploy']:
        assert 'npc-readiness' not in jobs[name].get('needs', [])
    assert 'npx convex run agent/diagnostics:llmPing' not in (root / 'deployment/deploy-convex.sh').read_text()


def test_status_reads_never_trigger_model_calls(monkeypatch):
    monkeypatch.setattr(town, 'active_completion', lambda *a, **kw: (_ for _ in ()).throw(AssertionError('status must not call model')))
    usage.set_readiness(False)
    assert town.public_npc_status()['data']['status'] == 'degraded'
    usage.set_readiness(True)
    assert town.public_npc_status()['data']['status'] == 'ready'
    assert usage.summary()['scenarios']['diagnostic']['requests'] == 0
