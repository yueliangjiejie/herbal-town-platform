# 生产入口与路径构建

本目录把两个前端统一到一个 HTTPS 站点（当前域名示例为 `healgardens.com`）：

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

## NPC 对话模型

测试服务器使用 DeepSeek V4 Flash 处理实时 NPC 对话；思考模式由服务端适配层关闭，
会话向量仅用于小镇对话记忆，不替代已审核知识检索。密钥只写入 Convex 服务端环境：

```bash
npx convex env set LLM_PROVIDER deepseek
npx convex env set DEEPSEEK_CHAT_MODEL deepseek-v4-flash
npx convex env set DEEPSEEK_API_URL https://api.deepseek.com
./deployment/set-deepseek-key.sh
```

最后一条命令必须在当前可见的交互式终端中运行；脚本会隐藏输入，并从 stdin
将 Key 传给 Convex CLI。不得把 Key 写入仓库、前端 `.env`、命令参数、命令历史或部署日志。
脚本默认仅尝试一次服务器密码，避免连续失败触发 SSH 封禁。若服务器使用专用私钥，显式指定：

```bash
DEPLOY_SSH_IDENTITY=/absolute/path/to/server-key ./deployment/set-deepseek-key.sh
```

远程账号还必须能够直接访问 Docker，或已配置无交互 `sudo -n docker`。脚本不接收、
传递或保存远程 sudo 密码。若使用 `ubuntu` 账号，可由管理员在腾讯云终端将其加入
`docker` 组，再退出并重新登录使权限生效。
已完成密钥写入后，可只做模型连通验证，不再输入或修改 Key：

```bash
VERIFY_ONLY=1 DEPLOY_SSH_TARGET=ubuntu@43.135.177.122 ./deployment/set-deepseek-key.sh
```

如果 DeepSeek 因余额或服务状态不可用，可切换到智谱 OpenAI 兼容接口。智谱 Key 同样只允许
在当前可见交互式终端中隐藏输入；脚本会先保存原提供商名称，智谱连通测试失败时恢复原提供商：

```bash
DEPLOY_SSH_TARGET=ubuntu@43.135.177.122 ./deployment/set-zhipu-key.sh
VERIFY_ONLY=1 DEPLOY_SSH_TARGET=ubuntu@43.135.177.122 ./deployment/set-zhipu-key.sh
```

默认使用 `glm-4.7-flash` 和 `https://open.bigmodel.cn/api/paas/v4`。不得把智谱 Key
写入命令参数、前端变量、仓库、部署日志或聊天记录。

本机演示必须在站点变量中显式保留 `http://`，例如 `APP_HOST=http://127.0.0.1:8088`、`CONVEX_HOST=http://127.0.0.1:8089`；只写 `127.0.0.1:8088` 会被 Caddy 识别为 HTTPS 站点，使用 HTTP 访问时返回 400。根路径 `/login`、`/register`、`/home` 会兼容跳转到 `/clinic/` 下对应页面。

本机预览使用 `deployment/Caddyfile.local`，它显式绑定 IPv4 `127.0.0.1`；不要用生产 `Caddyfile` 直接启动本机预览，否则部分 macOS 环境会只监听 IPv6，导致 `127.0.0.1:8088` 拒绝连接。`Caddyfile.local` 与生产 `Caddyfile` 保持相同的 `/town`、`/clinic` 无斜杠 308 重定向。

推荐用项目根目录的一键命令启动预览（会自动重启 FastAPI 注入 `CLINIC_FRONTEND_URL=http://127.0.0.1:8088`、检测并启动 Convex 容器、拉起 Caddy）：

```bash
./dev.sh preview
```

等价的手动启动方式（仅供排查参考）：

```bash
TOWN_DIST="$PWD/ai-town/dist" CLINIC_DIST="$PWD/clinic/frontend/dist" \
TCM_API_UPSTREAM=http://127.0.0.1:8000 \
caddy run --config deployment/Caddyfile.local --adapter caddyfile
```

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
5. 静态城市页/知识卡页与 sitemap 依赖重新构建发布：发布完成后必须在 Cloudflare 执行 Purge Cache（Caching → Configuration，按 URL 清除 `/town/city/*`、`/town/knowledge/*` 与 `/sitemap.xml`），否则边缘最长 1 个月不更新。源站对这些路径已发送 `Cache-Control: public, max-age=3600` 作为兜底。
5. 验收记录保存版本、提交、域名、时间、执行人、检查结果和回滚目标，但不得记录密码、Token 或票据。

## GitHub Actions 生产部署

`.github/workflows/deploy-production.yml` 使用 GitHub `production` Environment 部署 `main`：先通过现有 SSH 通道部署并初始化生产 Convex 函数与默认世界，再构建并校验两套前端，最后将版本暂存到服务器；远端通过 `caddy validate` 后才切换 `dist` 目录并 reload Caddy，失败时恢复上一版本。

### Convex 生产部署

工作流复用已有的 `DEPLOY_SSH_KEY`、`DEPLOY_KNOWN_HOSTS`、`DEPLOY_HOST` 和 `DEPLOY_USER`。部署脚本通过 SSH 隧道访问服务器本机 Convex，临时生成管理员凭证，完成函数部署、`init` 和默认世界校验后立即清理。无需新增或保存 Convex 管理密钥；不得把临时凭证写入聊天、仓库、日志或命令参数。

在仓库 Settings → Actions → Variables 配置构建所需的仓库 Variable：

```text
VITE_CONVEX_URL=https://convex.healgardens.com
VITE_GOOGLE_CLIENT_ID=<Google Auth Platform 的 Web 客户端 ID>
```

`VITE_GOOGLE_CLIENT_ID` 是可公开的客户端标识，应放在 GitHub Variable，不是 Secret。后端服务器的 `clinic/backend/.env` 同时设置同一个 `GOOGLE_OAUTH_CLIENT_ID`，然后重启 API。本流程不使用 Google 客户端密钥，禁止将密钥写入前端变量、GitHub 或仓库文件。

再在 Settings → Environments → `production` 配置以下 Variables：

```text
DEPLOY_HOST=<服务器地址>
DEPLOY_USER=<可写部署目录且可 sudo caddy reload 的用户>
DEPLOY_ROOT=<必须与 Caddyfile.healgardens 中的根目录一致>
DEPLOY_CADDY_CONFIG=<服务器实际使用的 Caddyfile 绝对路径>
DEPLOY_PUBLIC_URL=https://healgardens.com
```

配置以下 Secrets：

```text
DEPLOY_SSH_KEY       # 专用部署私钥
DEPLOY_KNOWN_HOSTS   # 预先核验过的服务器 host key，禁止在 workflow 中盲目 ssh-keyscan
```

Environment 应限制只允许 `main` 部署，并打开 Required reviewers。部署账号只授予发布目录写权限和 Caddy reload 所需的最小 sudo 权限；不要把私钥、Token 或生产 `.env` 提交到仓库。

## Cloudflare Workers Builds（可选静态镜像）

生产域名仍以 Caddy 源站为准，Cloudflare 负责 CDN、缓存和安全策略。仓库中的
`wrangler.jsonc` 与 `deployment/build-cloudflare-worker.sh` 只用于 Cloudflare
Workers Builds 中名为 `herbal-town-platform` 的静态镜像；它不是 API、Convex 或
主生产部署的替代品。

如果 Cloudflare Workers Builds 报 `Missing entry-point`，在该 Worker 的 Settings →
Build 中确认以下配置：

当前这个“仅静态资产” Worker 的构建日志实际执行的是“版本命令”，因此按下面的配置填写，
避免构建命令被平台跳过：

```text
Root directory: /
Build command: 留空
Deploy command: npx wrangler deploy
Version command: bash deployment/build-cloudflare-worker.sh && npx wrangler versions upload
Production branch: main
```

保存后重新点击“重试构建”，并在新的构建日志中确认出现
`[cloudflare] building production frontends`。如果构建详情仍显示旧的
`npx wrangler versions upload`，说明设置没有保存成功，需要回到 Settings → Build 再保存一次。

构建变量只需要配置公开的前端构建参数：

```text
VITE_CONVEX_URL=https://convex.healgardens.com
VITE_GOOGLE_CLIENT_ID=<Google Web client ID，可公开>
```

保存构建设置后，需要重新推送一个提交或在构建详情页点击“重试构建”；之前已经排队
的失败构建不会自动读取新设置。

脚本会将两个 Vite 构建分别放到 `.cloudflare/dist/town` 和
`.cloudflare/dist/clinic`，根路径只重定向到 `/town/`。不要把 API Key、Cloudflare
Token、服务器私钥或生产 `.env` 配置到这里。Workers 构建通过后，仍需在生产域名上
按 GitHub Actions 的 Caddy 流程验收；`workers.dev` 成功不能代替
`https://healgardens.com` 的生产验收。
