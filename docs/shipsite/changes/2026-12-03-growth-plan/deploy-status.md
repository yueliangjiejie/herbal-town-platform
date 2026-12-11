# 部署与构建状态 · strat-2026-12-03-fbf21bec（tool_ux）

记录本次变更相关构建检查（Workers Builds: herbal-town-platform）的问题定位与源码现状。
构建、检查与预览由平台运行时执行并记录，本文件不代为声明构建结果。

## 失败的检查与指名错误

- 检查：Workers Builds: herbal-town-platform（Cloudflare Workers Builds 生产构建，
  构建入口 `deployment/build-cloudflare-worker.sh` → `deployment/build-production.sh`）。
- 失败构建：fefdfd80-6ca2-42b2-a863-dc5b61165919。
- 失败步骤：clinic/frontend 的 `npm run build`（`vue-tsc -b && vite build && node scripts/inject-analytics.mjs`）。
- 指名错误：`clinic/frontend/src/lib/analytics.ts` 在 `vue-tsc -b` 下报两个 TS2339
  （访问了未在 `Window` 上声明的 `window.plausible`）。

## 源码现状（修复已集成）

当前源码中的 `clinic/frontend/src/lib/analytics.ts` 已重写为构建修复版并已随变更分支集成：

- 零新增依赖、自包含；在文件内用 `declare global` 声明 `window.plausible` 类型，
  指名的两个 TS2339 不复存在；
- 事件契约不变：仍只记 `use`（用了工具）与 `fun:result`（拿到结果）两个漏斗事件，
  经 `window.plausible` 队列上报，并派发 `town:funnel-event` 本地观测事件；
- ai-town 首页 `/` 的事件接线与原有内容、交互全部保留：
  `App.tsx` `enterTown()` 记 use，`Messages.tsx` 居民回复渲染记 fun:result；
- 无任何价格信息；未删除、跳过或削弱仓库既有检查（知识发布门禁与 CI 作业保持原样）。

## 第二次指名的构建错误与修复（179d84d8）

- 失败构建：179d84d8-6c0f-4d44-bb42-5554c8f66e79（同一检查 Workers Builds: herbal-town-platform，
  在首次修复集成后仍失败）。
- 首次修复已消除两个 TS2339，但 `plausibleQueue()` 仍把裸箭头函数字面量直接赋给
  「函数 & 可选属性」交叉类型（`PlausibleQueueFunction`）；strict 的 `vue-tsc -b` 下
  该赋值因源类型与目标没有共有属性而不被接受，构建继续卡在 clinic/frontend 的类型检查。
- 修复：改为与 `ai-town/src/lib/funnelEvents.ts`（已在 ai-town 构建的 `tsc` 下通过）相同的写法——
  先按纯函数签名 `PlausibleFunction` 定义入队函数（参数由上下文类型推断，无隐式 any），
  再经类型断言挂上 `q` 队列后写入 `window.plausible`。运行时行为不变，
  事件契约不变（仍只记 use 与 fun:result），ai-town 侧零改动。

## 本次提交范围

修复 `clinic/frontend/src/lib/analytics.ts` 的交叉类型赋值错误，并同步本部署状态记录；
由运行时按当前源码重建并复核 Workers Builds 的最终结果。
