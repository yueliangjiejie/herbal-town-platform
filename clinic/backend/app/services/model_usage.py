"""独立调用账本：只存场景、状态和用量，不存提示词、回复、用户或凭证。"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
import os
import sqlite3
import time

from app.core.config import settings

SCENARIOS = ('human_npc', 'npc_npc', 'diagnostic', 'knowledge_compile')


class UsageLimitError(Exception):
    pass


@contextmanager
def _connect():
    path = Path(settings.model_usage_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive creation gives the ledger restrictive permissions before SQLite opens it.
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
    except FileExistsError:
        pass
    db = sqlite3.connect(path, timeout=10)
    db.execute('''CREATE TABLE IF NOT EXISTS calls (
        id INTEGER PRIMARY KEY, started REAL NOT NULL, day TEXT NOT NULL,
        scenario TEXT NOT NULL, status TEXT NOT NULL, provider TEXT NOT NULL,
        model TEXT NOT NULL, reserved INTEGER NOT NULL, tokens INTEGER,
        latency_ms INTEGER, provider_requests INTEGER NOT NULL DEFAULT 1
    )''')
    db.execute('CREATE INDEX IF NOT EXISTS calls_started ON calls(started)')
    db.execute('CREATE INDEX IF NOT EXISTS calls_day_scenario ON calls(day,scenario)')
    try:
        with db:
            yield db
    finally:
        db.close()


def _day():
    # Accounting day follows the project's Beijing timezone.
    return datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()


def reserve(scenario: str, provider: str, model: str, upper_bound: int) -> int:
    if scenario not in SCENARIOS or upper_bound < 0:
        raise ValueError('invalid usage reservation')
    with _connect() as db:
        db.execute('BEGIN IMMEDIATE')
        # Across workers: reservation is committed before any paid request starts.
        recent = db.execute('SELECT count(*) FROM calls WHERE started > ? AND provider_requests > 0',
                            (time.time() - 60,)).fetchone()[0]
        if recent >= settings.model_requests_per_minute:
            raise UsageLimitError('rate_limit')
        if scenario == 'npc_npc':
            used = db.execute('SELECT COALESCE(sum(COALESCE(tokens, reserved)), 0) FROM calls WHERE day=? AND scenario=?',
                              (_day(), scenario)).fetchone()[0]
            if used + upper_bound > settings.npc_daily_token_budget:
                raise UsageLimitError('npc_budget')
        row = db.execute('INSERT INTO calls(started,day,scenario,status,provider,model,reserved) VALUES(?,?,?,?,?,?,?)',
                         (time.time(), _day(), scenario, 'reserved', provider, model, upper_bound))
        return row.lastrowid


def finish(call_id: int, status: str, tokens: int | None, latency_ms: int):
    # Missing provider usage remains unknown, never reported as zero consumption.
    if not isinstance(tokens, int) or isinstance(tokens, bool) or tokens < 0:
        tokens = None
    with _connect() as db:
        db.execute('UPDATE calls SET status=?,tokens=?,latency_ms=? WHERE id=?', (status, tokens, latency_ms, call_id))


def record_template():
    with _connect() as db:
        db.execute('INSERT INTO calls(started,day,scenario,status,provider,model,reserved,tokens,latency_ms,provider_requests) VALUES(?,?,?,?,?,?,?,?,?,?)',
                   (time.time(), _day(), 'npc_npc', 'template', 'local', 'template', 0, 0, 0, 0))


def summary() -> dict:
    with _connect() as db:
        result = {}
        for scenario in SCENARIOS:
            requests, templates, tokens, unknown = db.execute('''SELECT COALESCE(sum(provider_requests),0),
                COALESCE(sum(provider_requests=0),0),COALESCE(sum(tokens),0),
                COALESCE(sum(tokens IS NULL AND provider_requests>0),0) FROM calls WHERE day=? AND scenario=?''',
                (_day(), scenario)).fetchone()
            result[scenario] = {'requests': requests, 'templates': templates,
                                'reported_tokens': tokens, 'unknown_usage_requests': unknown}
    return {'day': _day(), 'timezone': 'Asia/Shanghai', 'scenarios': result,
            'npc_daily_token_budget': settings.npc_daily_token_budget,
            'requests_per_minute': settings.model_requests_per_minute}


def set_readiness(ready: bool):
    with _connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS readiness (id INTEGER PRIMARY KEY, ready INTEGER NOT NULL, checked_at REAL NOT NULL)')
        db.execute('INSERT OR REPLACE INTO readiness(id,ready,checked_at) VALUES(1,?,?)', (int(ready), time.time()))


def readiness_snapshot():
    with _connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS readiness (id INTEGER PRIMARY KEY, ready INTEGER NOT NULL, checked_at REAL NOT NULL)')
        row = db.execute('SELECT ready,checked_at FROM readiness WHERE id=1').fetchone()
    return {'status': ('ready' if row[0] else 'degraded') if row else 'unknown',
            'checked_at': row[1] if row else None}
