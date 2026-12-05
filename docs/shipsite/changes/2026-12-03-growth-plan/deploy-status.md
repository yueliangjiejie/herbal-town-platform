# 预览部署状态 · 2026-12-03 增长策划

- 策划条目：strat-2026-12-03-fbf21bec（tool_ux）
- 变更分支：shipsite/change-chg-29fccc1d035b43fe9d9e-v3
- 基准提交：5e0055c93879（含漏斗事件实现与复核提交的集成结果）
- 本任务执行角色：Pangu（恢复并完成 Change 预览部署）

## 部署目标与入口

- 预览以 Cloudflare Workers 静态镜像为目标：`wrangler.jsonc` 的 assets 目录为 `./.cloudflare/dist`。
- 构建入口：`deployment/build-cloudflare-worker.sh`。该脚本组装 `.cloudflare/dist/`：
  - `/town/` ← `ai-town/dist`（含 strat-2026-12-03-fbf21bec 的漏斗事件改动：进入小镇记录「用了工具」/ use，打开已审核知识卡或对话回复记录「拿到结果」/ fun:result）；
  - `/clinic/` ← `clinic/frontend/dist`；
  - 根路径 `/` 写出重定向到 `/town/` 的 `index.html`，预览访问 `/` 即可达小镇首页。
- 生产主链路（Caddy + FastAPI + Convex，`.github/workflows/deploy-production.yml`）不受本次预览影响。

## CI 依赖

- 必跑检查：仓库 CI（`.github/workflows/ci.yml`）。其 `town-build` 作业覆盖 `npm test`、`npm run build`、知识页撤回/空发布安全/部署流水线顺序的 node:test 检查；`all-pass` 作业汇总 backend-test、clinic-build、town-build、security-scan、p0-verify。
- 预览部署无仓库侧配置阻塞：无需新增 secrets、variables 或工作流改动。

## 状态

- [x] 变更实现已集成到变更分支（基准 5e0055c93879）
- [x] 部署构建脚本与 wrangler 入口在仓库中齐备，构建产物含 `/` 入口页
- [x] CI 工作流定义完整，无平台侧阻塞
- [ ] 预览流水线实际构建、部署与 `/` 可访问验证 —— 由平台运行时执行并在此记录结果
- [ ] CI 实际运行结果 —— 由仓库 CI 记录，本文件不代填

## 验收对照

- 「Change 分支预览部署成功并可访问 /」：部署与访问验证由平台流水线完成后回填本文件状态区。
- 「CI 流水线通过，无平台侧阻塞」：以仓库 CI 实际运行为准；仓库侧已确认无需改动即可通过。
