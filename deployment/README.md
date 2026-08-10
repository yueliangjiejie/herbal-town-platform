# 生产入口与路径构建

本目录把两个前端统一到一个 HTTPS 站点：

| 路径 | 上游 |
| --- | --- |
| `/town/` | AI Town 静态构建产物 |
| `/clinic/` | Vue 经方医馆静态构建产物 |
| `/api/`、`/uploads/` | FastAPI |
| `convex.<域名>` | Convex HTTP + WebSocket |

## 构建

在已安装 Node 依赖的前提下：

```bash
cp deployment/.env.production.example /tmp/herbal-town.production.env
set -a
source /tmp/herbal-town.production.env
set +a
./deployment/build-production.sh
```

构建脚本会分别以 `/town/` 和 `/clinic/` 作为 Vite base。不要直接把本地 `/ai-town` 构建产物挂载到 `/town`，否则静态资源路径会错位。

## Caddy

将 `Caddyfile` 中的环境变量注入 Caddy，并把 `TOWN_DIST`、`CLINIC_DIST` 指向构建产物目录：

```bash
caddy validate --config deployment/Caddyfile --adapter caddyfile
caddy run --config deployment/Caddyfile --adapter caddyfile
```

Caddy 会负责 HTTPS、静态 SPA fallback、FastAPI 反向代理和 Convex WebSocket 转发。生产环境不再暴露 3000、5173、8000、3210 到公网。

本机演示必须在站点变量中显式保留 `http://`，例如 `APP_HOST=http://127.0.0.1:8088`、`CONVEX_HOST=http://127.0.0.1:8089`；只写 `127.0.0.1:8088` 会被 Caddy 识别为 HTTPS 站点，使用 HTTP 访问时返回 400。根路径 `/login`、`/register`、`/home` 会兼容跳转到 `/clinic/` 下对应页面。

FastAPI 的 `CLINIC_FRONTEND_URL` 必须填写站点源地址（例如 `https://herbal.example.com`，不要追加 `/clinic`）。票据接口会在该地址后拼接 `/clinic/entry`；缺少此配置会错误跳回本机开发端口。

## 验收

1. `GET /town/` 返回 AI Town，且 `/town/assets/*` 不 404。
2. `GET /clinic/` 返回 Vue 应用，刷新 `/clinic/entry` 不 404。
3. `GET /health` 可由监控探活。
4. 登录后 `/api/town/clinic-entry` 能签发一次性票据。
5. 浏览器 Network 中 Convex 的 WebSocket 状态为 101/connected。
6. 医馆 API 与小镇 NPC 仍保持健康资料隔离。

验收账号和密码只能通过环境变量传入，不得写入脚本或提交到仓库。`DEPLOY_VERIFY_WS_URL` 需要填写完整的 Convex sync URL，并与当前前端 Convex 客户端协议版本一致：

```bash
DEPLOY_VERIFY_USERNAME='<验收账号>' \
DEPLOY_VERIFY_PASSWORD='<验收密码>' \
DEPLOY_VERIFY_WS_URL='https://convex.example.com/api/<客户端版本>/sync' \
./deployment/verify-deployment.sh https://herbal.example.com
```

脚本的生产模式还会检查 HTTPS 和公网端口 3000、5173、8000、3210 均不可连接。本机生产等价验收需显式设置 `DEPLOY_VERIFY_MODE=local`；本地通过不能替代真实域名验收。

## 发布与回滚

1. 每次发布把两套构建产物复制到独立的只读版本目录，例如 `/srv/ben-cao-herbal-town/releases/<版本>/town` 与 `clinic`。
2. 验证新目录后，再原子更新 `current` 软链接，并让 `TOWN_DIST`、`CLINIC_DIST` 指向 `current` 下的目录。
3. 运行本文件的全部验收项；失败时把 `current` 恢复到上一版本并执行 `caddy reload --config deployment/Caddyfile`。
4. 数据库迁移必须先备份，并使用单独的回滚方案；回滚前端文件不能替代数据库恢复。
5. 验收记录保存版本、提交、域名、时间、执行人、检查结果和回滚目标，但不得记录密码、Token 或票据。
