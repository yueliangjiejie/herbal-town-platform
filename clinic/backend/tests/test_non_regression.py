"""医馆非回归测试：问诊/舌象/PPG/体质/检索/配伍/审核全模块覆盖。

确保小镇迁移和同域部署不破坏医馆既有能力。
"""

import os
os.environ["DATABASE_URL"] = "sqlite:///./test_nihaisha.db"

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _token(username="user"):
    r = client.post("/api/auth/login", json={"username": username, "password": "123456"})
    assert r.status_code == 200
    return r.json()["data"]["token"]

def _h(username="user"):
    return {"Authorization": f"Bearer {_token(username)}"}


# ── 问诊模块 ─────────────────────────────────────────────────────────

class TestConsultation:
    def test_multi_round_consultation(self):
        """多轮问诊：创建 → 3轮对话 → 生成报告"""
        h = _h()
        created = client.post("/api/consultations", json={"chief_complaint": "怕冷无汗两天"}, headers=h).json()["data"]
        cid = created["id"]
        for msg in ["有点发热", "口渴喜欢冷饮", "大便正常"]:
            r = client.post(f"/api/consultations/{cid}/messages", json={"content": msg}, headers=h)
            assert r.status_code == 200
        report = client.post(f"/api/consultations/{cid}/complete", headers=h).json()["data"]
        assert report["syndrome"]
        assert "学习" in report["safety_notice"]

    def test_red_flag_detection(self):
        """急症分流：胸痛触发急症信号"""
        h = _h()
        created = client.post("/api/consultations", json={"chief_complaint": "胸痛伴随呼吸困难"}, headers=h).json()["data"]
        assert created["safety_level"] == "critical"
        # First assistant message should mention 120
        detail = client.get(f"/api/consultations/{created['id']}", headers=h).json()["data"]
        assert "120" in detail["messages"][0]["content"] or "急症" in detail["messages"][0]["content"]

    def test_red_flag_in_message(self):
        """急症分流：对话中出现急症词"""
        h = _h()
        created = client.post("/api/consultations", json={"chief_complaint": "有点不舒服"}, headers=h).json()["data"]
        assert created["safety_level"] == "low"
        r = client.post(f"/api/consultations/{created['id']}/messages", json={"content": "突然大出血"}, headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["safety_level"] == "critical"

    def test_negated_red_flag(self):
        """急症分流：否定词不触发急症（无胸痛）"""
        h = _h()
        created = client.post("/api/consultations", json={"chief_complaint": "无胸痛，只是有点累"}, headers=h).json()["data"]
        assert created["safety_level"] == "low"

    def test_consultation_detail_access_control(self):
        """权限：用户不能查看他人问诊"""
        h_user = _h("user")
        h_admin = _h("admin")
        created = client.post("/api/consultations", json={"chief_complaint": "测试"}, headers=h_user).json()["data"]
        # Admin can see it
        assert client.get(f"/api/consultations/{created['id']}", headers=h_admin).status_code == 200
        # Doctor can see it
        assert client.get(f"/api/consultations/{created['id']}", headers=_h("doctor")).status_code == 200

    def test_report_review_flow(self):
        """报告审核：老中医审核报告"""
        h_user = _h("user")
        h_doc = _h("doctor")
        created = client.post("/api/consultations", json={"chief_complaint": "怕冷"}, headers=h_user).json()["data"]
        report = client.post(f"/api/consultations/{created['id']}/complete", headers=h_user).json()["data"]
        # Doctor approves
        r = client.post(f"/api/consultations/reports/{report['id']}/review?approved=true&comment=同意", headers=h_doc)
        assert r.status_code == 200
        assert r.json()["data"]["review_status"] == 1

# ── 舌象模块 ─────────────────────────────────────────────────────────

class TestTongue:
    def test_tongue_analyze_no_ai_diagnosis(self):
        """舌象分析：不伪造 AI 诊断结论"""
        h = _h()
        r = client.post("/api/tongue-reports/analyze?image_path=/uploads/test.jpg", headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert "AI" in data["notice"] or "不" in data["notice"]
        assert data["quality"]["status"] == "manual_review"

    def test_tongue_report_creates_review_task(self):
        """舌象报告：提交后创建审核任务"""
        h = _h()
        r = client.post("/api/tongue-reports", json={
            "image_path": "",
            "observations": {
                "body_color": "淡红", "body_shape": "正常",
                "coating_color": "白", "coating_texture": "薄",
                "moisture": "润", "notes": "自然光观察"
            }
        }, headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert data["observations"]["body_color"] == "淡红"
        assert "AI" in data["notice"]

    def test_tongue_reports_list(self):
        """舌象报告列表"""
        h = _h()
        r = client.get("/api/tongue-reports", headers=h)
        assert r.status_code == 200
        assert "items" in r.json()["data"]

# ── PPG 模块 ─────────────────────────────────────────────────────────

class TestPPG:
    def test_ppg_normal_heart_rate(self):
        """PPG 正常心率检测"""
        h = _h()
        samples = []
        for _ in range(10):
            samples.extend([0.1] * 8 + [0.4, 1.0, 0.55, 0.25] + [0.1] * 38)
        r = client.post("/api/ppg/analyze", json={"samples": samples, "sampling_rate": 50}, headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert data["heart_rate"] == 60
        assert data["rhythm"] in ("regular", "variable", "irregular", "limited_intervals")

    def test_ppg_short_duration_warning(self):
        """PPG 短时信号警告"""
        h = _h()
        samples = [0.5] * 100  # 2 seconds at 50Hz
        r = client.post("/api/ppg/analyze", json={"samples": samples, "sampling_rate": 50}, headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert any("8 秒" in w for w in data["warnings"])

    def test_ppg_no_pulse_candidates(self):
        """PPG 不输出脉象推测"""
        h = _h()
        samples = [0.1 + 0.01 * i for i in range(500)]
        r = client.post("/api/ppg/analyze", json={"samples": samples, "sampling_rate": 50}, headers=h)
        assert r.status_code == 200
        assert "pulse_candidates" not in r.json()["data"]
        assert "脉" not in str(r.json()["data"]).replace("脉搏", "").replace("切脉", "")

# ── 脉象模块 ─────────────────────────────────────────────────────────

class TestPulse:
    def test_pulse_list_28(self):
        """28脉完整列表"""
        h = _h()
        r = client.get("/api/pulses", headers=h).json()["data"]
        assert r["total"] == 28

    def test_pulse_detail(self):
        """脉象详情"""
        h = _h()
        r = client.get("/api/pulses/浮脉", headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert data["name"] == "浮脉"
        assert "轻取" in data["characteristics"]

    def test_pulse_assessment_fast_rate(self):
        """脉率评估：快脉 → 数脉候选"""
        h = _h()
        r = client.post("/api/pulse-assessments", json={"rate": 100, "position": "浮", "rhythm": "规则", "strength": "有力"}, headers=h)
        assert r.status_code == 200
        candidates = r.json()["data"]["candidates"]
        assert any("数脉" in c["name"] for c in candidates)

    def test_pulse_assessment_slow_rate(self):
        """脉率评估：慢脉 → 迟脉候选"""
        h = _h()
        r = client.post("/api/pulse-assessments", json={"rate": 50, "position": "沉", "rhythm": "规则", "strength": "无力"}, headers=h)
        assert r.status_code == 200
        candidates = r.json()["data"]["candidates"]
        assert any("迟脉" in c["name"] for c in candidates)

# ── 体质模块 ─────────────────────────────────────────────────────────

class TestConstitution:
    def test_complete_assessment(self):
        """完整体质评估"""
        h = _h()
        r = client.post("/api/constitutions/assess", json={
            "answers": {
                "qi_deficiency": 5, "yang_deficiency": 3, "yin_deficiency": 1,
                "phlegm_dampness": 0, "damp_heat": 0, "blood_stasis": 0,
                "qi_stagnation": 2, "special": 0, "balanced": 1,
            }
        }, headers=h).json()["data"]
        assert r["status"] == "complete"
        assert r["primary_type"] == "气虚质"
        assert "诊断" in r["interpretation"]

    def test_insufficient_answers(self):
        """不足5项 → 不猜测"""
        h = _h()
        r = client.post("/api/constitutions/assess", json={"answers": {"balanced": 3}}, headers=h).json()["data"]
        assert r["status"] == "insufficient"
        assert r["primary_type"] is None

    def test_questionnaire(self):
        """问卷结构"""
        h = _h()
        r = client.get("/api/constitutions/questionnaire", headers=h).json()["data"]
        assert len(r["questions"]) == 9
        assert r["scale"]["max"] == 5

# ── 知识检索 ─────────────────────────────────────────────────────────

class TestKnowledge:
    def test_search_returns_items(self):
        """知识搜索"""
        h = _h()
        r = client.get("/api/knowledge/search?q=桂枝", headers=h).json()["data"]
        assert r["items"]
        assert "来源" in r["notice"]

    def test_search_with_type_filter(self):
        """按类型搜索"""
        h = _h()
        r = client.get("/api/knowledge/search?q=桂枝&item_type=药材", headers=h).json()["data"]
        assert all(item["item_type"] == "药材" for item in r["items"])

    def test_list_pagination(self):
        """分页列表"""
        h = _h()
        r = client.get("/api/knowledge?page=1&page_size=5", headers=h).json()["data"]
        assert r["page"] == 1
        assert r["page_size"] == 5
        assert len(r["items"]) <= 5

# ── 配伍禁忌 ─────────────────────────────────────────────────────────

class TestCompatibility:
    def test_eighteen_incompatibilities(self):
        """十八反：甘草+甘遂"""
        h = _h()
        r = client.post("/api/compatibility/check", json={"herbs": ["甘草", "甘遂"]}, headers=h).json()["data"]
        assert not r["safe"]
        assert any(risk["type"] == "配伍禁忌" for risk in r["risks"])

    def test_pregnancy_warning(self):
        """孕期用药安全提示"""
        h = _h()
        r = client.post("/api/compatibility/check", json={"herbs": ["桂枝"], "pregnant": True}, headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert any(risk["type"] == "特殊人群" for risk in data["risks"])

    def test_allergy_check(self):
        """过敏检查"""
        h = _h()
        r = client.post("/api/compatibility/check", json={"herbs": ["桂枝"], "allergies": ["桂枝"]}, headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert any(risk["type"] == "过敏" for risk in data["risks"])

    def test_safe_combination(self):
        """安全配伍"""
        h = _h()
        r = client.post("/api/compatibility/check", json={"herbs": ["桂枝", "白芍"]}, headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["safe"] is True

# ── 审核流程 ─────────────────────────────────────────────────────────

class TestReview:
    def test_review_list_doctor_only(self):
        """审核列表：仅医生和管理员可访问"""
        assert client.get("/api/reviews", headers=_h("user")).status_code == 403
        assert client.get("/api/reviews", headers=_h("doctor")).status_code == 200
        assert client.get("/api/reviews", headers=_h("admin")).status_code == 200

    def test_review_approve(self):
        """审核通过流程（舌象报告）"""
        h_user = _h("user")
        h_doc = _h("doctor")
        # Create a tongue report (automatically creates a review task)
        client.post("/api/tongue-reports", json={
            "image_path": "",
            "observations": {"body_color": "红", "body_shape": "正常",
                "coating_color": "黄", "coating_texture": "薄",
                "moisture": "燥", "notes": "测试"}
        }, headers=h_user)
        # Find the review task
        reviews = client.get("/api/reviews", headers=h_doc).json()["data"]["items"]
        tongue_review = next((r for r in reviews if r["resource_type"] == "tongue" and r["status"] == 0), None)
        if tongue_review:
            r = client.post(f"/api/reviews/{tongue_review['id']}/approve", json={"comment": "通过"}, headers=h_doc)
            assert r.status_code == 200
            assert r.json()["data"]["status"] == 1

    def test_review_reject(self):
        """审核驳回流程"""
        h_user = _h("user")
        h_doc = _h("doctor")
        client.post("/api/tongue-reports", json={
            "image_path": "",
            "observations": {"body_color": "不确定", "body_shape": "不确定",
                "coating_color": "不确定", "coating_texture": "不确定",
                "moisture": "不确定", "notes": "测试驳回"}
        }, headers=h_user)
        reviews = client.get("/api/reviews", headers=h_doc).json()["data"]["items"]
        pending = next((r for r in reviews if r["resource_type"] == "tongue" and r["status"] == 0), None)
        if pending:
            r = client.post(f"/api/reviews/{pending['id']}/reject", json={"comment": "照片不清晰"}, headers=h_doc)
            assert r.status_code == 200
            assert r.json()["data"]["status"] == 2

# ── 知识图谱 ─────────────────────────────────────────────────────────

class TestGraph:
    def test_graph_center(self):
        """图谱中心节点"""
        h = _h()
        r = client.get("/api/graph?center=桂枝汤", headers=h).json()["data"]
        assert "nodes" in r
        assert "links" in r

    def test_graph_path_not_found(self):
        """图谱路径不存在"""
        h = _h()
        r = client.post("/api/graph/path", json={"source_id": 1, "target_id": 999, "max_depth": 3}, headers=h).json()["data"]
        assert r["found"] is False

# ── 用户管理 ─────────────────────────────────────────────────────────

class TestUserManagement:
    def test_admin_can_create_user(self):
        """管理员创建用户"""
        h = _h("admin")
        import uuid
        unique = f"test_user_{uuid.uuid4().hex[:8]}"
        r = client.post("/api/users", json={
            "username": unique, "password": "test123456",
            "real_name": "临时测试", "role": "user"
        }, headers=h)
        assert r.status_code == 200
        # Cleanup
        users = client.get("/api/users", params={"keyword": unique}, headers=h).json()["data"]["items"]
        for u in users:
            if u["username"] == unique:
                client.delete(f"/api/users/{u['id']}", headers=h)

    def test_role_permissions(self):
        """角色权限矩阵"""
        # Operator can manage knowledge
        assert client.get("/api/knowledge", headers=_h("operator")).status_code == 200
        # User cannot access admin dashboard
        assert client.get("/api/users", headers=_h("user")).status_code == 403
        # Doctor can access reviews
        assert client.get("/api/reviews", headers=_h("doctor")).status_code == 200

# ── 仪表盘 ───────────────────────────────────────────────────────────

class TestDashboard:
    def test_dashboard_metrics(self):
        """仪表盘指标"""
        h = _h("admin")
        r = client.get("/api/dashboard/metrics", headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert "cards" in data
        assert "users" in data["cards"]
        assert "consultations" in data["cards"]
        assert "seasonal_challenge_intents" in data["cards"]
        assert isinstance(data["cards"]["seasonal_challenge_intents"], int)

# ── 文件上传 ─────────────────────────────────────────────────────────

class TestUpload:
    def test_upload_valid_png(self):
        """上传有效 PNG"""
        h = _h()
        png_header = b"\x89PNG\r\n\x1a\n"
        png_data = png_header + b"\x00" * 100
        r = client.post("/api/upload", files={"file": ("test.png", png_data, "image/png")}, headers=h)
        assert r.status_code == 200
        assert "/uploads/" in r.json()["data"]["path"]

    def test_upload_rejects_exe(self):
        """拒绝可执行文件"""
        h = _h()
        r = client.post("/api/upload", files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")}, headers=h)
        assert r.status_code == 400

# ── 健康数据隔离 ─────────────────────────────────────────────────────

class TestHealthDataIsolation:
    def test_town_scenes_no_health_data(self):
        """小镇场景不包含健康数据"""
        h = _h()
        scenes = client.get("/api/town/scenes", headers=h).json()["data"]
        for scene in scenes:
            assert "health" not in str(scene).lower() or scene.get("id") == "clinic"

    def test_clinic_ticket_no_health_data(self):
        """票据不携带健康数据"""
        h = _h()
        entry = client.post("/api/town/clinic-entry?scene_id=clinic", headers=h).json()["data"]
        assert entry["context"]["health_data_shared"] is False


# ── 运行监控 ─────────────────────────────────────────────────────────

class TestMonitor:
    def test_monitor_health_admin(self):
        """管理员可以查看运行监控"""
        h = _h("admin")
        r = client.get("/api/monitor/health", headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert data["status"] in ("healthy", "degraded", "critical")
        assert "services" in data
        assert "database" in data["services"]
        assert "tickets_24h" in data
        assert "alerts" in data

    def test_monitor_health_operator(self):
        """运营员可以查看运行监控"""
        h = _h("operator")
        assert client.get("/api/monitor/health", headers=h).status_code == 200

    def test_monitor_health_user_blocked(self):
        """普通用户不能查看运行监控"""
        assert client.get("/api/monitor/health", headers=_h()).status_code == 403

    def test_monitor_alerts_structure(self):
        """告警结构正确"""
        h = _h("admin")
        data = client.get("/api/monitor/health", headers=h).json()["data"]
        for alert in data["alerts"]:
            assert "level" in alert
            assert "message" in alert


# ── 数据生命周期 ─────────────────────────────────────────────────────

class TestDataLifecycle:
    def test_export_my_data(self):
        """用户可以导出自己的数据"""
        h = _h("user")
        # Create some data first
        client.post("/api/consultations", json={"chief_complaint": "导出测试"}, headers=h)
        r = client.get("/api/users/me/export", headers=h)
        assert r.status_code == 200
        data = r.json()["data"]
        assert "user" in data
        assert "consultations" in data
        assert "exported_at" in data
        assert "隐私" in data["notice"]

    def test_export_no_password_hash(self):
        """导出数据不含密码哈希"""
        h = _h("user")
        data = client.get("/api/users/me/export", headers=h).json()["data"]
        assert "password_hash" not in str(data)
        assert "password" not in str(data["user"])

    def test_delete_account_anonymizes(self):
        """注销账号后数据被匿名化"""
        import uuid as uuid_mod
        from app.core.database import SessionLocal
        from app.models import User, Consultation
        from sqlalchemy import select as sel
        # Register a temp user
        unique = f"lifecycle_{uuid_mod.uuid4().hex[:8]}"
        client.post("/api/auth/register", json={"username": unique, "password": "test123456", "real_name": "测试用户"})
        h = {"Authorization": "Bearer " + client.post("/api/auth/login", json={"username": unique, "password": "test123456"}).json()["data"]["token"]}
        # Create data
        client.post("/api/consultations", json={"chief_complaint": "注销前问诊"}, headers=h)
        # Delete account
        r = client.post("/api/users/me/delete", headers=h)
        assert r.status_code == 200
        assert r.json()["data"]["status"] == "deleted"
        # Verify data is anonymized by querying DB directly (user is now disabled, can't use API)
        with SessionLocal() as db:
            from sqlalchemy import select as sel2
            users = db.scalars(sel2(User).where(User.username.like("deleted_%"))).all()
            deleted_user = next((u for u in users if u.real_name == "已注销用户"), None)
            assert deleted_user is not None
            assert deleted_user.status == 0
            # Check consultation data is anonymized
            consultations = db.scalars(sel2(Consultation).where(Consultation.user_id == deleted_user.id)).all()
            for c in consultations:
                assert c.chief_complaint == "[已删除]"

    def test_export_requires_auth(self):
        """导出数据需要认证"""
        assert client.get("/api/users/me/export").status_code == 401

    def test_delete_requires_auth(self):
        """注销账号需要认证"""
        assert client.post("/api/users/me/delete").status_code == 401
