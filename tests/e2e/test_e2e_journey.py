"""E2E 测试：覆盖小镇进入 → 城市切换 → 寻路 → 采集 → 任务 → 票据 → 医馆 → 返回小镇。

使用 FastAPI TestClient 模拟完整用户旅程，不依赖浏览器。
验证同域部署后各模块间的集成正确性。
"""

import os
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

os.environ["DATABASE_URL"] = "sqlite:///./test_e2e.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
PROJECT_ROOT = Path(__file__).resolve().parents[2]


def login(username="user", password="123456"):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"登录失败: {r.text}"
    return {"Authorization": f"Bearer {r.json()['data']['token']}"}


# ── E2E-1: 游客引导 → 登录 → 小镇首页 ───────────────────────────────

class TestGuestOnboardingToTown:
    def test_health_check_before_login(self):
        """游客可以先看到健康状态"""
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["data"]["status"] in ("ok", "degraded")

    def test_login_returns_token(self):
        """登录返回 JWT token"""
        h = login("user")
        assert "Bearer" in h["Authorization"]

    def test_town_scenes_accessible_after_login(self):
        """登录后可以访问小镇场景"""
        h = login("user")
        scenes = client.get("/api/town/scenes", headers=h).json()["data"]
        assert len(scenes) == 5
        assert any(s["id"] == "clinic" for s in scenes)

    def test_town_npcs_hide_unsigned_knowledge_cards(self):
        """未完成真实签核前，NPC 不公开内置知识卡"""
        h = login("user")
        npcs = client.get("/api/town/npcs", headers=h).json()["data"]
        assert len(npcs) == 6
        assert not any(npc["knowledge_cards"] for npc in npcs)


# ── E2E-2: 城市切换与漫游 ───────────────────────────────────────────

class TestCitySwitchAndExploration:
    def test_city_presets_available(self):
        """广西四城预设可用"""
        h = login("user")
        presets = client.get("/api/town/city-presets", headers=h).json()["data"]
        cities = {item["hometown"] for item in presets["items"]}
        assert {"南宁市", "防城港市", "桂林市", "玉林市"}.issubset(cities)

    def test_city_assets_list(self):
        """城市资产列表可获取"""
        h = login("user")
        assets = client.get("/api/town/city-assets", headers=h).json()["data"]
        assert len(assets["items"]) >= 4
        # 南宁有碰撞网格
        nanning = next(a for a in assets["items"] if a["city_id"] == "nanning")
        assert nanning["collision_available"] is True
        assert len(nanning["walkable"]) == 26

    def test_city_asset_detail(self):
        """单个城市资产详情"""
        h = login("user")
        detail = client.get("/api/town/city-assets/nanning", headers=h).json()["data"]
        assert detail["city_id"] == "nanning"
        assert detail["tiles_w"] == 38
        assert detail["tiles_h"] == 26

    def test_nanning_14_points_reachable(self):
        """南宁 14 个采集点 BFS 可达"""
        city_path = PROJECT_ROOT / "ai-town/public/canvas-town/cities/nanning.json"
        city = json.loads(city_path.read_text(encoding="utf-8"))
        grid = city["walkable"]
        tile_dim = city["tileDim"]
        rows, cols = len(grid), len(grid[0])
        start = (city["player"]["startX"] // tile_dim, city["player"]["startY"] // tile_dim)

        from collections import deque
        queue = deque([start])
        reachable = {start}
        while queue:
            x, y = queue.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < cols and 0 <= ny < rows and grid[ny][nx] == 1 and (nx, ny) not in reachable:
                    reachable.add((nx, ny))
                    queue.append((nx, ny))

        points = {}
        for zone in city["zones"].values():
            for scene in zone["scenes"]:
                points[scene["name"]] = (scene["x"] // tile_dim, scene["y"] // tile_dim)
        assert len(points) == 14
        assert all(pt in reachable for pt in points.values())


# ── E2E-3: 学习任务与进度 ───────────────────────────────────────────

class TestTasksAndProgress:
    def test_task_catalog(self):
        """任务目录可用"""
        h = login("user")
        tasks = client.get("/api/town/tasks", headers=h).json()["data"]
        assert tasks["items"]
        for task in tasks["items"]:
            assert "id" in task
            assert "title" in task
            assert "target" in task

    def test_progress_update_and_persist(self):
        """进度更新后在下次请求中可见"""
        h = login("user")
        tasks = client.get("/api/town/tasks", headers=h).json()["data"]
        task_id = tasks["items"][0]["id"]

        # Update progress to 50% of target
        target = tasks["items"][0]["target"]
        r = client.post(f"/api/town/tasks/{task_id}/progress", json={"progress": max(1, target // 2)}, headers=h)
        assert r.status_code == 200

        # Verify persistence
        progress = client.get("/api/town/progress", headers=h).json()["data"]
        assert progress["completed_count"] >= 0
        task_progress = next((p for p in progress["items"] if p["id"] == task_id), None)
        if task_progress:
            assert task_progress["progress"] >= 1

    def test_progress_complete_task(self):
        """完成任务（进度达到 target）"""
        h = login("user")
        tasks = client.get("/api/town/tasks", headers=h).json()["data"]
        task_id = tasks["items"][0]["id"]
        target = tasks["items"][0]["target"]

        r = client.post(f"/api/town/tasks/{task_id}/progress", json={"progress": target}, headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["completed_count"] >= 1


# ── E2E-4: 一次性票据 → 医馆入口 ────────────────────────────────────

class TestClinicTicketFlow:
    def test_full_ticket_journey(self):
        """完整票据流程：签发 → 消费 → 不可重放"""
        h = login("user")

        # 1. 签发票据
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h).json()["data"]
        assert entry["context"]["health_data_shared"] is False
        ticket = parse_qs(urlparse(entry["url"]).query)["ticket"][0]

        # 2. 消费票据
        consumed = client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
        assert consumed.status_code == 200
        assert consumed.json()["data"]["health_data_shared"] is False
        assert consumed.json()["data"]["scene_id"] == "clinic"

        # 3. 重放 → 410
        replay = client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
        assert replay.status_code == 410

    def test_ticket_expired(self):
        """过期票据被拒"""
        from datetime import datetime, timedelta
        from app.core.database import SessionLocal
        from app.models import TownEntryTicket

        h = login("user")
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h).json()["data"]
        ticket = parse_qs(urlparse(entry["url"]).query)["ticket"][0]

        # Manually expire the ticket
        with SessionLocal() as db:
            row = db.query(TownEntryTicket).order_by(TownEntryTicket.id.desc()).first()
            row.expires_at = datetime.utcnow() - timedelta(seconds=1)
            db.commit()

        expired = client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
        assert expired.status_code == 410
        assert "过期" in expired.json()["msg"]

    def test_ticket_invalid_token(self):
        """伪造票据被拒"""
        r = client.post("/api/town/clinic-entry/consume", json={"ticket": "fake-token-1234567890"})
        assert r.status_code == 410

    def test_ticket_audit_events(self):
        """票据事件有审计记录"""
        from app.core.database import SessionLocal
        from app.models import TownEntryTicketEvent

        h = login("user")
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h).json()["data"]
        ticket = parse_qs(urlparse(entry["url"]).query)["ticket"][0]
        client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})
        client.post("/api/town/clinic-entry/consume", json={"ticket": ticket})  # replay

        with SessionLocal() as db:
            events = {e.event_type for e in db.query(TownEntryTicketEvent).all()}
        assert "issued" in events
        assert "consumed" in events
        assert "replayed" in events

    def test_unprotected_scene_rejected(self):
        """不存在的场景被拒"""
        h = login("user")
        r = client.post("/api/town/clinic-entry?scene_id=nonexistent", headers=h)
        assert r.status_code == 404


# ── E2E-5: 安全边界 ─────────────────────────────────────────────────

class TestSecurityBoundary:
    def test_unauthenticated_access_blocked(self):
        """未认证访问被拒"""
        assert client.get("/api/town/scenes").status_code == 401
        assert client.get("/api/town/city-assets").status_code == 401
        assert client.post("/api/town/clinic-entry").status_code == 401

    def test_user_cannot_access_admin_endpoints(self):
        """普通用户不能访问管理员端点"""
        h = login("user")
        assert client.get("/api/users", headers=h).status_code == 403
        assert client.get("/api/reviews", headers=h).status_code == 403

    def test_health_data_never_shared(self):
        """健康数据始终不共享"""
        h = login("user")
        # Town scenes
        scenes = client.get("/api/town/scenes", headers=h).json()["data"]
        assert "health" not in json.dumps(scenes).lower().replace("health_data_shared", "")
        # Clinic entry
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h).json()["data"]
        assert entry["context"]["health_data_shared"] is False

    def test_unpublished_city_asset_no_map(self):
        """未审核城市资产不返回地图"""
        h = login("user")
        assets = client.get("/api/town/city-assets", headers=h).json()["data"]
        for asset in assets["items"]:
            if not asset.get("public_ready"):
                assert asset["map_image"] is None

    def test_food_memory_blocked_claims(self):
        """药膳记录拒绝疗效宣称"""
        h = login("user")
        r = client.post("/api/town/food-memories", json={
            "hometown": "南宁市", "title": "治疗糖尿病药膳",
            "share_consent": True
        }, headers=h)
        assert r.status_code == 422

    def test_file_path_scan_no_file_protocol(self):
        """canvas-town 无 file:// 路径"""
        canvas_dir = PROJECT_ROOT / "ai-town/public/canvas-town"
        for path in canvas_dir.rglob("*"):
            if not path.is_file() or path.suffix in (".png", ".jpg"):
                continue
            content = path.read_text(encoding="utf-8", errors="ignore")
            assert "file://" not in content, f"Found file:// in {path}"


# ── E2E-6: 医馆非回归 ───────────────────────────────────────────────

class TestClinicNonRegression:
    def test_consultation_after_clinic_entry(self):
        """通过票据进入医馆后可以问诊"""
        h = login("user")
        # Enter clinic
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h)
        assert entry.status_code == 200
        # Consultation works independently
        created = client.post("/api/consultations", json={"chief_complaint": "怕冷无汗"}, headers=h)
        assert created.status_code == 200

    def test_knowledge_search_after_clinic_entry(self):
        """进入医馆后知识检索可用"""
        h = login("user")
        client.post("/api/town/clinic-entry?scene_id=clinic", headers=h)
        r = client.get("/api/knowledge/search?q=桂枝", headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["items"]

    def test_compatibility_check_independent(self):
        """配伍检查独立于小镇"""
        h = login("user")
        r = client.post("/api/compatibility/check", json={"herbs": ["甘草", "甘遂"]}, headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["safe"] is False
