# 增长事件契约 v2：use / fun:result（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 对齐快照：`1d1920fde87e161dc43fffca9a089bd82718aa25`（pinned base）
- 版本说明：v1 的触发点描述（`backToTown()`、`Consultation.vue send()`、`Messages.tsx` 未接线）与当前代码不符，**已作废**。本 v2 记录**代码事实**，并把已知偏离集中到第 6 节；逐项评审证据见同目录 `qa-report.md`。
- 事件范围：**只有 `use` 与 `fun:result`**；不新增第三个事件名，不新增其他埋点。
- 内容边界：本文件**不涉及价格**——不含价格、金额、套餐、优惠、支付相关字段与文案。
- 证据等级：对上述快照的**静态源码阅读**。本轮**未**构建、未打开浏览器、未查询分析后台；本文件不声明任何事件已上线、已预览、已部署或已在真实浏览器中验证。

## 0. 事件一览（现状）

| 事件 | 页面 | 触发函数 | 触发时机 | props（实际） |
| --- | --- | --- | --- | --- |
| `use` | clinic `/` | `enterTown('town')` | 点击「← 药膳小镇」，在 `window.location.href` 赋值前同步调用 | `surface=landing`、`target=town` |
| `use` | clinic `/town` | `openTown()` | 点击「进入小镇」或「定制我的家乡」，跳转前 | `surface=town-portal`、`target=town`（两 CTA 共用，见 D1） |
| `fun:result` | clinic `/knowledge` | `openCard(item)` | 点击知识卡列表项，`isApprovedCard(item)` 为真时 | `surface=knowledge`、`target=knowledge_card`，另可带 `card_id=<number>`（见 D3） |
| `fun:result` | ai-town 小镇对话 | `Messages` 内 `useEffect` | 当前会话出现一条新消息：作者非本人、文本非空、不在基线/去重集合中 | **无 props**（`trackPlausibleEvent(FUN_RESULT_EVENT)` 未传第二参，见 D2） |

## 1. 上报出口

### 1.1 clinic：`clinic/frontend/src/lib/analytics.ts`

- 白名单：`const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']`；`trackEvent()` 首行即 `if (!ALLOWED_EVENTS.includes(name)) return` —— 非白名单事件名在触达 `window.plausible` 之前被丢弃，props 一并丢弃。
- 通道：自托管 Plausible 自定义事件 `window.plausible(name, { props })`。
- 队列：`resolveReporter()` 在 `window.plausible` 不是函数时安装带 `q` 数组的队列桩（保留既有队列），脚本加载后冲刷；已是函数则直接复用，不重复安装。
- 降级：无 `window` 直接 return；异常静默吞掉，不阻塞交互、不向调用方抛错。
- 本模块**不自建** `<script>`：加载由构建期注入（`analytics.ts` 注释指向 `clinic/frontend/scripts/inject-analytics.mjs`，本轮未读取该文件）与 ai-town 侧兜底组件负责。

### 1.2 ai-town：`ai-town/src/components/Analytics.tsx`

- `export const FUN_RESULT_EVENT = 'fun:result'`；调用处复用常量，避免拼写漂移。
- `trackPlausibleEvent(event, props?)`：`window.plausible` 不是函数时返回 `false`，**不排队、不重试**，事件直接丢弃；成功转交返回 `true`。
- `AnalyticsScripts()`：按 `script[data-domain=…]` 查重后加载脚本（`PLAUSIBLE_DOMAIN` 默认 `healgardens.com`，`PLAUSIBLE_SRC` 默认 `https://plausible.shipsolo.io/js/script.js`），本身不发事件。
- 该侧**没有**事件名白名单（D6）。

通道对照：自托管 Plausible 承载自定义事件；Cloudflare Web Analytics 只有页面浏览与性能，不能用于验证本契约。

## 2. 触发点明细与单次约束

### 2.1 `use` / 首页（`Landing.vue`）

- 绑定：导航区「← 药膳小镇」按钮（唯一调用点 `enterTown('town')`）。
- 顺序：先 `trackEvent('use', { surface: 'landing', target })`，再 `window.location.href = townUrl + '/'`；同步入队，不延迟跳转。
- 单次：一次点击 1 条；页面加载、渲染、路由变化均不上报（文件内无挂载期埋点）。
- 同页未接线：登录、开始使用、注册并开始、已有账号。

### 2.2 `use` / 门户（`TownPortal.vue`）

- 「进入小镇」与「定制我的家乡」共用 `openTown()`，两者产生**完全相同**的 payload；`openClinic()`（前往经方医馆）不接线。
- 与 §2.1 属同一段连续导航，一次进入小镇可能记 2 条 `use`（D1）。

### 2.3 `fun:result` / 知识卡（`Knowledge.vue`）

- 触发：列表项 `@click = openCard(item)` → 选中并清空 `pathResult` → `isApprovedCard(item)` 为真时上报。
- 单次：一次点击 1 条；再次点击同一张卡再记 1 条（每次打开＝一次结果）。
- `card_id`：仅当 `Number(item.id)` 为有限数值时附带（D3）；`Number('')`/`Number(null)` 会得到 `0`。
- 未接线：`search()`、类型筛选、回车检索、`showGraph()`、`findPath()`。

### 2.4 `fun:result` / 对话回复（`ai-town/src/components/Messages.tsx`）

- 基线：切换到新会话时把当前全部消息 id 写入去重集合后返回，**打开历史会话不计**。
- 去重：同一 `_id` 只处理一次，重渲染与滚动不重复计数。
- 过滤：跳过本人消息与空文本；流式失败且未落库的路径不触发。
- 偏差：判据是「非本人消息」，其他真人玩家的消息也会计数（D2）；上报不带 props。

## 3. 明确不接线清单

| 位置 | 交互 | 是否接线 |
| --- | --- | --- |
| `Landing.vue` | 登录、开始使用、注册并开始、已有账号 | 否 |
| `TownPortal.vue` | 前往经方医馆（`openClinic()`） | 否 |
| `Knowledge.vue` | 检索、类型筛选、回车检索、查看关联图谱、选择终点、查询最短路径、未找到路径提示 | 否 |
| `Messages.tsx` | 消息渲染、正在输入提示、结束交谈并前往… 目的地按钮 | 否 |
| `Analytics.tsx` | 脚本加载（`AnalyticsScripts()`） | 否（只加载脚本，不发事件） |

## 4. 字段与隐私边界

允许上报：事件名、`surface`、`target`（固定枚举），以及知识卡的**内容主键** `card_id`（数值，可选，D3 待确认）。

禁止上报：

- **价格、金额、套餐、优惠、支付相关信息**；
- 知识卡标题、正文、`source`；
- 用户提问、主诉、症状、舌脉、体质、问诊或辨证草稿；
- 小镇 NPC 或真人对话文本；
- 用户标识（id、手机号、邮箱、token）；
- 任何自由文本字段或来源页 raw query。

实现核对：clinic 的 3 个调用点均只传固定枚举字符串（知识卡额外传数值 `card_id`）；ai-town 侧完全不传 props。

## 5. 可观测证据口径

完整步骤、预期 payload 与观测记录表见 `qa-report.md` 第 9 节。要点：

- 必须同时具备交互半段（操作 + 界面变化）与事件半段（发往 `https://plausible.shipsolo.io/api/event` 的请求体 / HAR / Console 队列长度），并勾选 Preserve log。
- 判读请求体：`n` 为事件名，`p` 为 props。
- 必须覆盖负样本：页面加载、刷新、本人消息、历史会话、筛选、图谱、路径查询、请求失败均应为 0 条。
- 通道未配置时：clinic 侧事件只入 `window.plausible.q` 队列（可能随跳转卸载丢失），ai-town 侧直接丢弃（返回 false）——只能记为「未配置，后台无数据」，不得计为上线或验收通过。

## 6. 偏离与待确认（定位与影响见 `qa-report.md` 第 8 节）

| 编号 | 摘要 |
| --- | --- |
| D1 | 门户页 `openTown()` 与首页 `enterTown()` 双上报，两个 CTA 共用同一 payload |
| D2 | 小镇 `fun:result` 无 props，且以「非本人消息」为判据 |
| D3 | 知识卡 payload 附带可选 `card_id`，空 id 会产生 `0` |
| D4 | `isApprovedCard()` 为黑名单式，已审核前提依赖 `/knowledge` 服务端过滤 |
| D5 | 事件丢失路径：跨文档跳转时队列可能随卸载丢弃；ai-town 脚本未就绪时直接丢弃 |
| D6 | ai-town 侧无事件名白名单 |
| D7 | `<Messages>` 多实例导致同一回复重复计数的可能性未排除 |
| D8 | `VITE_TOWN_URL` 等部署变量未核查，两个视图默认目标不一致 |
| D9 | v1 契约触发点段落与实现不符，已由本 v2 取代 |

## 7. 声明

- 本文件是**事件契约与证据口径**，不是上线证明，也不是验收通过通知。
- 写成时：未运行 `vite build`、未运行 lint/单测、未打开浏览器、未访问分析后台，未做任何提交、预览或部署动作。
- 任何运行时事实以 `qa-report.md` 第 9 节的执行结果与 CI 记录为准。
- 本文件不涉及价格，不含任何用户健康文本。
