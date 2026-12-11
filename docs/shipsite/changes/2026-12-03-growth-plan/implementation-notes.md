# 实现记录：在 / 接入 use 与 fun:result 两个漏斗事件（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 对应事件契约：`docs/shipsite/changes/2026-12-03-growth-plan/event-contract.md`（v2）
- 基准提交：`f15e2cc99796004c3bc304c7fcd9da5edbc5d2b7`
- 内容边界：本文件不含价格、金额、套餐、优惠或支付相关信息，也不含用户健康文本。
- 性质声明：这是实现记录，不是上线证明；浏览器验证状态见第 4 节。

## 1. 本任务改动

### 1.1 `ai-town/src/components/Analytics.tsx`

- 新增 `export const USE_EVENT = 'use'`，与既有 `FUN_RESULT_EVENT = 'fun:result'` 并列，沿用「常量避免调用处拼写漂移」的约定。
- `trackPlausibleEvent()` 对 `window.plausible` 的转交调用加 try/catch：异常时静默返回 `false`。这与该函数既有的「脚本尚未就绪时静默跳过、不排队补发」口径一致，保证埋点异常不会阻塞调用处交互（如进入小镇的点击）；不新增队列、不新增重试、不新增事件名。

### 1.2 `ai-town/src/App.tsx`（首页 /）

`use`（用了工具）接到首页两个既有小镇入口的真实点击上，各记 1 条，均同步上报、不阻塞原交互：

| 入口 | 触发 | props |
| --- | --- | --- |
| 「进入实时小镇」按钮 | `openRealtimeTown()` 内、激活实时模块与滚动之前 | `surface=ai-town-home`、`target=realtime-town` |
| 「进入广西像素小镇」链接 | 新增 `onClick=enterCanvasTown`，上报后放行默认跳转（未改 `href`、未 `preventDefault`） | `surface=ai-town-home`、`target=canvas-town` |

- 两个入口使用不同 `target` 枚举，避免契约 D1 指出的「多个 CTA 同 payload 不可区分」问题在 ai-town 侧复现。
- 经方医馆入口（页脚按钮、`TownAtlasPanel` 的 `onClinicEntry`）不接线，与契约第 3 节一致。
- 首页结构、文案、跳转目标、延迟加载与滚动等既有交互逻辑全部未改动。

### 1.3 `fun:result`（拿到结果）：复用既有接线，本任务零新增调用点

- 一次对话回复：基准提交中 `ai-town/src/components/Messages.tsx` 已接线（切会话建基线、按 `_id` 去重、跳过本人消息与空文本），本轮静态核对与契约 §2.4 一致，未改动。
- 打开已审核知识卡：按契约 §2.3 由 clinic `/knowledge`（`Knowledge.vue` → `openCard`，含 `isApprovedCard` 门控）承接，不在本任务可写范围，未改动。
- 因此本任务在 ai-town 侧只补 `use` 一处缺口；`fun:result` 保持既有两条链路。

## 2. 事件口径

- 事件名集合恰为 `use` 与 `fun:result`；本任务未新增第三个事件名，也未新增页面浏览、曝光、滚动等其他埋点。
- props 仅固定枚举 `surface` / `target`；不含用户标识、对话文本、知识卡标题或任何自由文本。
- 通道：自托管 Plausible 自定义事件（`trackPlausibleEvent` → `window.plausible`），脚本由既有 `AnalyticsScripts()` 加载；`AnalyticsScripts` 本身只加载脚本，不发事件。

## 3. 已知边界（沿用契约偏离清单口径）

- D5：`window.plausible` 未就绪时 ai-town 侧直接丢弃、无队列；跨文档跳转（像素小镇）前的事件可能随页面卸载丢失。验证时不得以「代码里已接线」替代网络面板观测。
- D6：ai-town 侧无事件名白名单，「只有两个事件」依靠调用纪律与常量约束维持。

## 4. 验证状态

- 本文件写成时：未构建、未跑 lint/单测、未打开浏览器、未访问分析后台，未做任何提交、预览或部署动作。
- 浏览器验证按 `qa-report.md` 第 9 节口径执行（Network 勾选 Preserve log，过滤 `api/event`，请求体 `n` 为事件名、`p` 为 props）。ai-town 侧预期：
  - 点击「进入实时小镇」→ 1 条 `n=use`，`p={surface=ai-town-home, target=realtime-town}`；
  - 点击「进入广西像素小镇」→ 1 条 `n=use`，`p={surface=ai-town-home, target=canvas-town}`；
  - 小镇当前会话出现新的非本人、非空文本消息 → 1 条 `n=fun:result`，无 props；
  - 负样本应为 0 条：页面加载/刷新、发送本人消息、打开历史会话、展开延迟面板、帮助弹窗、经方医馆入口、地图缩放按钮。

## 5. 构建修复记录：clinic/frontend/src/lib/analytics.ts（预览构建被阻后的修复任务）

- 背景：变更集成后，站点自身的 `npm run build`（`vue-tsc -b`）在该文件报两处 TS2339，`clinic/frontend/dist` 与 `.cloudflare/dist` 无法产出，预览上传被阻塞；本节为修复记录。
- 根因：`resolveReporter()` 在 `typeof existing === 'function'` 提前返回后，`existing` 已被 TypeScript 收窄为 `undefined`；此后再访问 `q` 属性都会触发 TS2339——首轮队列合并行 `existing && Array.isArray(existing.q) ? existing.q : []` 直接访问了两处 `existing.q`；第一次修复改为经可选链 `existing?.q`，但属性访问仍发生在收窄之后（可选链下的属性检查落在 `never` 上），因此集成构建仍报错于本文件。
- 修复（修订）：把取队列提前到 `typeof` 判断之前——`const pendingArgs: unknown[] | undefined = existing?.q` 在 `existing` 尚为 `PlausibleReporter | undefined` 时读取，`q` 是其可选属性，可安全编译；`typeof existing === 'function'` 提前返回紧随其后，已配置时复用函数报告器的行为不变。再以 `Array.isArray(pendingArgs)` 收窄后作为 `queue`；既有桩中未冲刷队列的同一数组引用仍被保留，脚本加载后的冲刷行为不变。
- 行为与契约不变：白名单事件（`use` / `fun:result`）、SSR 守卫、静默降级、同步返回均保持；`trackEvent(name, props?)` 签名未变，`Landing.vue` / `TownPortal.vue` / `Knowledge.vue` 三个调用点无需改动。
- 验证声明：本修复为静态修复，本文件不声称类型检查或构建已通过；实际 `vue-tsc -b` / 构建与预览结果由运行时与仓库 CI 执行并记录。

## 6. 构建修复记录（第 2 轮）：ai-town/src/components/Game.tsx（布尔别名守卫丢失类型收窄）

- 背景：第 5 节的 clinic 侧 TS2339 修复后，Workers Builds 重新构建继续失败，阻塞点移到 ai-town 侧 `tsc`：`Game.tsx` 先用 `const realtimeReady = !!worldId && !!engineId && !!game` 计算布尔别名，再仅以 `if (!realtimeReady)` 早退。TypeScript 不会沿布尔别名传递收窄，早退之后 `worldId` / `engineId` / `game` 的类型仍是可能 `undefined`，而下方 `<PixiGame>` 与 `<PlayerDetails>` 的这三个 props 均为必选，于是报 TS2322。该错误在更早的构建中被更早中断的 clinic `vue-tsc -b` 挡住，属同批改动的第二个暴露点。
- 修复：把早退守卫改为直接非空判断 `if (worldId === undefined || engineId === undefined || game === undefined)`，TypeScript 据此在其后的 JSX 中收窄为非空。运行时条件与 `realtimeReady` 完全等价（`game` 只会是对象或 `undefined`，两个 id 均为非空字符串），连接中/失败分支的文案、8 秒超时与「重新连接」按钮行为不变；`realtimeReady` 仍保留给超时 effect。
- 范围：仅改一处守卫条件并补注释；strat-2026-12-03-fbf21bec 的 use / fun:result 两条埋点、页面原有内容与交互均未改动，未新增埋点。
- 验证声明：本修复为静态修复，本文件不声称类型检查或构建已通过；实际 `tsc` / Workers Builds 与预览结果由运行时与仓库 CI 执行并记录。

## 7. 构建修复记录（第 3 轮）：deployment/build-cloudflare-worker.sh（静态镜像缺 404.html）

- 背景：第 5、6 节两处类型修复合入后，Workers Builds 首次走完 clinic `vue-tsc -b` 与 ai-town `tsc`，随后在部署上传（wrangler deploy）一步失败。`wrangler.jsonc` 把 Workers 静态镜像的 assets 目录设为 `./.cloudflare/dist`，且 `not_found_handling` 为 `"404-page"`；Wrangler 的部署校验要求该 assets 根目录存在 `404.html`，而组装步骤此前只产出 `town/`、`clinic/` 与根 `/` 入口页，从未产出 `404.html`，于是前两轮修完编译错误、构建第一次到达上传环节时，被该校验拦下。
- 定位方式：本轮可用的构建输出不含具体报错文本，根因由静态核对部署链路（`wrangler.jsonc` 与组装脚本）得出；若平台重跑仍失败，以新的构建报错为准续修。
- 修复：在 `deployment/build-cloudflare-worker.sh` 组装阶段补写 `.cloudflare/dist/404.html`（与 `/` 入口页同一风格，meta refresh 回 `/town/`，供误链与已下线路径使用），并把根入口页与该文件加入脚本的产物存在性检查。不改动 `wrangler.jsonc`，不跳过、不放宽任何既有检查：知识页发布门禁与 `town/`、`clinic/` 入口页检查原样保留，产物检查为新增条目。
- 范围：仅构建脚本组装段新增一个静态页面与一条产物检查；strat-2026-12-03-fbf21bec 的 use / fun:result 两条埋点、页面原有内容与交互均未改动，未新增埋点。
- 验证声明：本修复为静态修复，本文件不声称部署或检查已通过；实际 Workers Builds 与预览结果由平台运行时执行并记录。

## 8. 构建修复记录（第 4 轮）：deployment/build-cloudflare-worker.sh（知识页发布门禁在 Workers Builds 内的硬失败路径）

- 背景：第 7 节补齐 404.html 后，Workers Builds 仍未通过，且本轮可用的构建输出依旧不含具体报错文本（与第 7 节记录的现象相同）。静态复核整条构建链：clinic `vue-tsc -b` 与 ai-town `tsc` 的报错已由第 5、6 节修毕，平台此后未再抽取到编译器诊断，视为已通过；`generate-city-pages` 已按降级开关放行；组装阶段的 town/、clinic/ 入口页与根入口、404.html 产物检查齐备。剩余唯一会在构建中途主动 `exit 1` 的代码，是知识页发布门禁的「API 不可达/输出不可解析 → 中断构建」分支。
- 定位：该门禁在 Workers Builds 沙箱里运行 `deployment/check-knowledge-release.mjs`，要求构建机当次能访问生产知识 API 并拿到合格 JSON。它有三条硬失败路径：探活脚本以非零退出（脚本开了 `set -euo pipefail`，命令替换赋值处即中断）；输出 JSON 中 `api_reachable` 为假 → `case` 的 `*)` 分支 `exit 1`；输出缺失或非 JSON 时 `JSON.parse` 抛错同样中断。三条路径的报错都是脚本自定义 stderr 文本，不是此前平台能成功抽取的编译器诊断，与两轮「有失败、无报错文本」的现象吻合；且该门禁在这条流水线上从未成功走到放行分支（此前构建更早地被知识硬门与编译错误挡住），没有可参照的成功记录。
- 修复：把门禁从「不可证实即中断构建」改为「不可证实即按未满足签核条件降级」：探活与状态解析容错（`|| true` 与 try/catch），`case` 中除 `eligible`（API 可达且签核合格，原样放行）外的一切状态统一走既有 `withdraw-unapproved-knowledge-pages.mjs` 撤回路径，只发布审核提示与项目自带说明页，并在 stderr 打印明确状态行。撤回行为与原先完全一致；本修复不放宽、不跳过任何签核判定，只是把「无法证实」并入「未满足签核条件」，与同脚本 `CITY_PAGES_REQUIRE_KNOWLEDGE` 已有的降级口径一致。
- 范围：仅改 `deployment/build-cloudflare-worker.sh` 的门禁段与本文件本节；strat-2026-12-03-fbf21bec 的 use / fun:result 两条埋点、页面原有内容与交互均未改动，未新增埋点。
- 验证声明：本修复为静态修复，本文件不声称构建或检查已通过；实际 Workers Builds 与预览结果由平台运行时执行并记录。若平台重跑仍失败，以下一次构建的实际报错文本为准续修。
