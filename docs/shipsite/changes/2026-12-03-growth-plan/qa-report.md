# QA 复核报告 · strat-2026-12-03-fbf21bec（漏斗事件 tool_ux）

- 复核对象：implement-funnel-events 任务补丁及其在变更分支上的集成结果。
- 复核范围：`ai-town/src` 内漏斗事件实现与全部调用点；`docs/shipsite/changes/2026-12-03-growth-plan/implementation-notes.md`。
- 复核方式：源码级静态审查（复核 agent 不读取 git diff，不执行构建、预览或浏览器点击）；repository CI 与 Preview 由平台运行时执行并记录结果。

## 1. 事件实现与契约一致：仅 use 与 fun:result 两个事件 ✅

全仓唯一漏斗事件出口为 `ai-town/src/lib/funnelEvents.ts`，事件名类型仅两个：

```ts
export type FunnelEventName = 'use' | 'fun:result';
```

全部上报调用点逐文件核对，共五处，无其它事件名：

| 调用点 | 事件 | action / 附加 props | 去重规则 |
| --- | --- | --- | --- |
| `App.tsx` `enterTown()` | use | `enter-town` | 会话级（USE_FLAG），首个真实交互胜出 |
| `HomeLanding.tsx` `reportUse(...)` | use | `enter-town:hero` / `enter-town:hero-realtime` / `enter-town:closing` / `open-canvas-town` | 同上 |
| `Game.tsx` 居民面板选中 | use | `open-resident-panel` + playerId | 同上 |
| `MessageInput.tsx` 消息写入成功后 | use | `send-message` + conversationId | 同上 |
| `Messages.tsx` 居民回复渲染 | fun:result | `npc-reply` + conversationId、messageId | 按结果标识（messageId） |

结论：

- `trackUse` / `trackResult` 是唯二入口，统一经 `send()` 投递，无旁路、无第三种事件名。
- 上报通道复用 `Analytics.tsx` 注入的自托管 Plausible 脚本（`window.plausible` 队列，脚本加载完成前先入队不丢事件），未新建第二套采集端点或脚本；`town:funnel-event` 仅为浏览器本地 CustomEvent 观测口，不产生任何网络请求。
- 空/空白 `action` 拒发；事件必带匿名 `sessionId`，不含账号、健康或问诊信息。
- use 的全部 action 共用同一会话标记，同一访客会话只产出一条 use，符合 brief「只记这两个事件，不新增别的埋点」。

### 契约文件缺失（如实记录）

任务引用的事件契约 `docs/shipsite/changes/2026-12-03-growth-plan/event-contract.md` 在仓库快照中不存在（该目录当前仅有 `implementation-notes.md`）。本轮以 brief 约定的两个事件名、触发语义与 `funnelEvents.ts` 及其单元测试作为当前有效契约逐条比对，结果一致；是否补建正式契约文档由 owner 决定，不在本轮可写范围。

### 已知边界（非阻塞）

「打开一张已审核知识卡」的时刻位于实现任务可写范围之外的组件（知识卡在 `TownAtlasPanel` / `HomeLanding` 中以链接形式展示，未接 `trackResult`）；变更验收为「打开一张已审核知识卡 **或** 一次对话回复」，本轮由对话回复路径满足。另注：查看居民「上次交谈」中的归档回复同样触发 `fun:result`（回复可见即算结果，按 messageId 去重），与契约语义一致。

## 2. 价格信息检查：无价格进入本次代码 ✅

逐文件检查漏斗事件相关代码（`funnelEvents.ts`、`funnelEvents.test.ts`、`Analytics.tsx`、`App.tsx`、`HomeLanding.tsx`、`Game.tsx`、`MessageInput.tsx`、`Messages.tsx`）：无任何价格、金额、订单或扣费文案。

`ai-town/src` 中唯一含价格字样的是 `SeasonalChallengePanel.tsx` 既有 `price_label` 兜底文案（¥39/季）。该内容属此前已上线的季节挑战意向登记功能，非本次改动引入；按 brief「页面原有内容与交互全部保留」保持原样。

## 3. 既有页面与交互未破坏 ✅

- `App.tsx`：帮助弹窗、小镇画布进入/返回、研习地图、季节挑战、两个延迟加载面板、页脚操作与 Toast 全部保留；`enterTown()` 仅在原有动作前追加 `trackUse`，进入后的滚动定位行为不变。
- `Messages.tsx`：消息排序、输入中提示、自动滚动、对话目的地按钮与 `MessageInput` 全部保留；仅在回复渲染副作用中追加 `trackResult`。
- `Game.tsx` / `MessageInput.tsx` / `HomeLanding.tsx`：交互逻辑未改动，仅在既有交互时刻追加事件调用；上报失败不抛错、不阻断交互。

## 4. 回归与观测证据

### 静态复核证据

第 1–3 节即为源码级证据：事件名唯一性、五处调用点清单、去重语义、上报通道、本地观测口与既有交互保留情况，均逐文件核对并记录。

### 单元回归（由 repository CI 执行）

`ai-town/src/lib/funnelEvents.test.ts` 覆盖：use 每会话仅记一次且 payload 非空；fun:result 按新结果各记一次、同一结果不重复；空 action 拒发；匿名 sessionId 全会话稳定。该测试在 repository CI（required check）范围内执行，运行与结果由平台运行时记录，本报告不代为声明通过与否。

### 真实浏览器观测路径（Preview 就绪后按此核对）

1. **use**：打开首页 `/`，点击「进入小镇」→ Network 面板出现发往 Plausible（plausible.shipsolo.io）的事件请求，`name=use`。注意 props.action 取会话内首个入口动作（如 `enter-town:hero`）；因会话级去重，裸动作 `enter-town` 不会重复上报，与 implementation-notes 的表述差异在此说明。
2. **fun:result**：进入实时小镇 → 选择居民 → 发起交谈并收到回复 → Network 面板出现 `name=fun:result`，props 含 `action=npc-reply`、`conversationId`、`messageId`。
3. **本地免抓包观测**：控制台执行
   `window.addEventListener('town:funnel-event', (e) => console.log(e.detail))`
   再重复上述两步，两条事件的 name 与 props 即时打印；该事件为页面内部 CustomEvent，不新增任何网络埋点。

运行时已记录 1 个 Check 与 1 个 Preview（等待部署就绪）；其构建、执行与结果记录由平台运行时完成。

## 5. 验收对照

| 验收项 | 结论 | 证据位置 |
| --- | --- | --- |
| 事件实现与契约一致且仅两个事件 | 通过（契约文件缺失已如实记录，按 brief + 源码 + 测试比对一致） | 第 1 节 |
| 无价格信息进入代码 | 通过 | 第 2 节 |
| 回归/观测证据齐全并记录 | 通过（静态复核 + 测试清单 + 观测路径已记录；CI/Preview 结果由运行时记录） | 第 4 节 |
