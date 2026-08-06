# 倪海厦经方中医辨证系统

契约驱动的 FastAPI + Vue 3 全栈应用，面向管理员、老中医、普通用户与知识库运营人员。

> 重要：本项目是中医知识学习和辨证辅助工具，不替代执业医师面诊，不提供可照做的处方剂量或针灸指令。

## 快速启动（零配置 SQLite）

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
npm install
npm run dev
```

前端：`http://localhost:3000`  
接口文档：`http://localhost:8000/docs`

## 预置账号

| 角色 | 用户名 | 密码 |
| --- | --- | --- |
| 管理员 | admin | 123456 |
| 老中医 | doctor | 123456 |
| 知识库运营 | operator | 123456 |
| 普通用户 | user | 123456 |

## MySQL 模式

1. 导入 `nihaisha_tcm.sql`。
2. 复制 `backend/.env.example` 为 `backend/.env`。
3. 根据实际环境修改 `DATABASE_URL` 和 `JWT_SECRET`。

## 契约

`contracts/openapi.yaml` 是前后端集成的基线契约；FastAPI 运行时契约可从 `/openapi.json` 获取。
