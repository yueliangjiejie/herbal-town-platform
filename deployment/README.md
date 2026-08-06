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
caddy run --config deployment/Caddyfile --adapter caddyfile
```

Caddy 会负责 HTTPS、静态 SPA fallback、FastAPI 反向代理和 Convex WebSocket 转发。生产环境不再暴露 3000、5173、8000、3210 到公网。

## 验收

1. `GET /town/` 返回 AI Town，且 `/town/assets/*` 不 404。
2. `GET /clinic/` 返回 Vue 应用，刷新 `/clinic/entry` 不 404。
3. `GET /health` 可由监控探活。
4. 登录后 `/api/town/clinic-entry` 能签发一次性票据。
5. 浏览器 Network 中 Convex 的 WebSocket 状态为 101/connected。
6. 医馆 API 与小镇 NPC 仍保持健康资料隔离。
