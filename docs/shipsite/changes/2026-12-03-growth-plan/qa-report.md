# QA 报告：use / fun:result 确定性评审与浏览器可观测性证据（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 对应事件契约：`docs/shipsite/changes/2026-12-03-growth-plan/event-contract.md`
- 评审基准提交：`ee0b817ac8b9`（本报告只对应该快照）
- 评审性质：**确定性评审**。全部结论来自对仓库内源码的**静态阅读**，本次评审过程中**没有运行** `vite build`、没有运行 lint/单测、没有打开浏览器、没有访问任何分析后台。
- 声明：本报告**不构成**任何提交、预览、部署、上线或验收通过的声明，也**不声称**任何事件已在生产环境产生数据。

## 0. 结论速览

| 核查项 | 结论 | 证据位置 |
| --- | --- | --- |
| 事件名白名单 | 通过：运行时白名单恰为 `['use','fun:result']`，其余事件名直接丢弃 | `clinic/frontend/src/lib/analytics.ts` → `ALLOWED_EVENTS` / `trackEvent()` |
| 新增事件数量 | 通过：全仓新增自定义事件仅上述两条，调用点 3 处、事件名 2 个 | `Landing.vue`、`Knowledge.vue`、`Consultation.vue` |
| `use` 触发时机 | 通过（静态）：`backToTown()` 内、`window.location.href` 赋值**之前**同步调用 | `Landing.vue` → `backToTown()` |
| `fun:result`（知识卡） | 通过（静态）：列表项点击 → `openCard()`，且受 `isApprovedCard(item)` 门控 | `Knowledge.vue` → `openCard()` |
| `fun:result`（问诊回复） | 通过（静态）：`send()` 中 assistant 消息入列后、`reply` 非空时调用 | `Consultation.vue` → `send()` |
| 字段最小化 | 通过（静态）：`props` 仅为固定枚举字符串，无自由文本/价格/正文/健康信息/id | 3 处调用点 + `trackEvent()` 的 `{ ...props }` 浅拷贝 |
| 既有内容与交互未回归 | 静态阅读未见删除或改写，仅新增一行调用/抽出 `openCard()`；**浏览器层未验证** | 三个视图的 template 与 script 段 |
| 浏览器可观测性 | **未验证**：本报告给出复现步骤与观测点，但未实际执行 | 见第 6 节 |
| 部署/预览/上线 | **不作任何声明**：本次未构建、未预览、未部署 | — |

## 1. 评审范围

| 文件 | 角色 | 本次评审关注点 |
| --- | --- | --- |
| `clinic/frontend/src/lib/analytics.ts` | 上报唯一出口 | 事件名白名单、降级、字段透传 |
| `clinic/frontend/src/views/Landing.vue` | 「进入小镇」真实交互（`use`） | 触发时机、跳转前完成、页面内容保留 |
| `clinic/frontend/src/views/Knowledge.vue` | 「打开已审核知识卡」（`fun:result`） | 触发时机、审核门控、原有检索/图谱交互保留 |
| `clinic/frontend/src/views/Consultation.vue` | 「一次对话回复」（`fun:result`） | 触发时机、空回复不触发、草稿与流程保留 |
| `clinic/frontend/scripts/inject-analytics.mjs` | 构建期注入统计脚本 | 是否被本次改动破坏、承载自定义事件的通道 |
| `docs/shipsite/changes/2026-12-03-growth-plan/event-contract.md` | 实现契约 | 实现与契约的一致/偏离项 |

## 2. 事件名白名单核查

### 2.1 运行时白名单（源码事实）

`clinic/frontend/src/lib/analytics.ts`：

```ts
const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']

export function trackEvent(name: string, props?: TrackedEventProps): void {
  if (!ALLOWED_EVENTS.includes(name)) return
  ...
}
```

结论：白名单是**前置硬门控**——非白名单事件名在触达 `window.plausible` 之前即 return，不会发出任何数据（含 props）。这满足「只记这两个事件，不新增别的埋点」的确定性约束。

### 2.2 新增埋点调用点清单

| # | 文件 | 触发函数 | 事件名 | props | 触发时刻 |
| --- | --- | --- | --- | --- | --- |
| 1 | `views/Landing.vue` | `backToTown()` | `use` | `{ surface: 'landing', target: 'town' }` | `window.location.href = ...` 赋值之前 |
| 2 | `views/Knowledge.vue` | `openCard(item)` | `fun:result` | `{ surface: 'knowledge', target: 'knowledge_card' }` | 列表项点击后、详情渲染前，且 `isApprovedCard(item)` 为真 |
| 3 | `views/Consultation.vue` | `send()` | `fun:result` | `{ surface: 'consultation', target: 'consultation_reply' }` | assistant 消息 `push` 之后、`reply` 为真 |

事件名集合恰为 `{use, fun:result}`；调用点 3 处，事件名 2 个——数量与命名均符合契约第 3 节与验收口径。

### 2.3 确定性复查方法（本次未执行，供后续 CI/人工复跑）

```bash
grep -Rn "trackEvent(" clinic/frontend/src
grep -Rn "fun:result\|'use'\|\"use\"" clinic/frontend/src
```

预期：`trackEvent(` 的出现位置仅限 `lib/analytics.ts`（定义与内部调用）与上述 3 个视图；事件名字面量仅 `use`、`fun:result` 两个。

### 2.4 与 `event-contract.md` 的偏离（记录，不修改）

| 契约要求 | 实际实现 | 影响评估 |
| --- | --- | --- |
| 路径 `clinic/frontend/src/utils/analytics.ts` | `clinic/frontend/src/lib/analytics.ts` | 无功能影响；文档与代码路径不一致 |
| 导出 `trackGrowthEvent(name, props)` | 导出 `trackEvent(name, props)` | 无功能影响；命名不一致 |
| `GrowthEventProps` 为 `surface`/`target` 联合类型严格收敛 | `TrackedEventProps = Record<string, string | number | boolean>` | **类型层不再禁止传入文本或 id**，最小化只靠调用点纪律保障 |
| 契约给出 `GrowthEventName` 联合类型 | `TrackedEventName = 'use' | 'fun:result'`（已定义）但 `trackEvent` 形参为 `string` | 事件名靠运行时白名单兜底，可接受 |

结论：上述偏离不破坏「仅两条事件 + 固定枚举字段」的**运行时**行为，但削弱了类型层的防回归能力，列为待确认项 D2。

## 3. 触发时机核查

### 3.1 `use` —— `/` 上「进入小镇」

源码（`Landing.vue`）：

```ts
function backToTown() {
  // 真实交互时同步上报（入队即返回），不阻塞、不延迟跳转。
  trackEvent('use', { surface: 'landing', target: 'town' })
  window.location.href = `${townUrl}/`
}
```

结论（静态）：

1. 绑定元素为 `.landing-nav-actions` 内 `<el-button text @click="backToTown">← 药膳小镇</el-button>`，属**真实用户交互**（点击），非生命周期/自动触发。
2. 上报在导航赋值**之前**同步执行，符合契约 5.1「卸载前同步入队」的要求。
3. 单次点击只调用一次（单一 `@click`，无 `keyup`/`mouseenter` 叠加），不构成重复计数。
4. `trackEvent` 同步返回、内部吞掉异常，`window.location.href` 赋值不会被埋点阻塞或中断。
5. `use` 只记录点击动作，**不依赖跳转是否成功**（`/town/` 属另一应用，见 D3 风险）。

### 3.2 `fun:result`（一）—— 打开一张已审核知识卡

源码（`Knowledge.vue`）：

```ts
function isApprovedCard(item:any){ ... }
function openCard(item:any){selected.value=item;pathResult.value=null;if(isApprovedCard(item))trackEvent('fun:result',{surface:'knowledge',target:'knowledge_card'})}
```

模板绑定由内联表达式改为 `@click="openCard(item)"`。

结论（静态）：

1. 触发点是**列表项点击并打开详情**这一「拿到结果」时刻，符合契约 5.2。
2. 门控：`isApprovedCard(item)` 为假时**不上报**（但详情仍会渲染——只影响计数，不影响原有交互）。
3. 检索、`showGraph()`、`findPath()`、搜索框回车均**未**接线，未扩大埋点范围。
4. 单次点击只调一次；重复点击已选中的卡片会再记一次——属「再次打开卡片」的语义，符合「每次拿到结果 1 次」。
5. 审核判定为黑名单式（见 D1），「已审核」前提**依赖 `/knowledge` 服务端过滤**，本报告无法从仓库内证实。

### 3.3 `fun:result`（二）—— 一次对话回复

源码（`Consultation.vue` `send()` 片段，单行压缩后）：

```ts
const reply=response&&response.data?response.data.next_question:''
messages.value.push({sender:'assistant',content:reply})
if(reply)trackEvent('fun:result',{surface:'consultation',target:'consultation_reply'})
```

结论（静态）：

1. 触发点在 assistant 消息入列**之后**、`finally` 之前，即「回复已完成并展示」的时刻，符合契约 5.3。
2. `reply` 为空/`undefined` 时不触发——满足「无 assistant 消息时不触发」。
3. `start()`（开场提问）、`complete()`（生成辨证草稿）、`load()`（历史加载）均**未**接线，符合契约的明确排除项。
4. 请求抛错时进入 `finally`，不会执行到上报语句，满足「请求失败不触发」。

### 3.4 重复计数风险（静态分析）

| 场景 | 结论 |
| --- | --- |
| 键盘回车发送（`@keyup.enter="send"`）+ 点击发送 | 两者是**互斥的一次性交互**，每次仅走一遍 `send()`，不叠加 |
| 同一 `click` 冒泡多次 | `article` 上只有一个 `@click`，子元素无独立处理，不叠加 |
| Plausible 脚本未加载 → 后续加载 | 事件先入 `window.plausible.q`，脚本加载后统一冲刷，不会重复入队 |
| 队列桩与已加载脚本并存 | `resolveReporter()` 在 `window.plausible` 已是函数时直接复用，不重装桩 |

## 4. 字段最小化与隐私核查

### 4.1 实际上报字段

| 事件 | 上报内容 | 结论 |
| --- | --- | --- |
| `use` | 名称 `use` + `surface:'landing'` + `target:'town'` | 仅固定枚举 |
| `fun:result` | 名称 `fun:result` + `surface:'knowledge'` + `target:'knowledge_card'` | 仅固定枚举 |
| `fun:result` | 名称 `fun:result` + `surface:'consultation'` + `target:'consultation_reply'` | 仅固定枚举 |

`trackEvent()` 仅做 `{ props: { ...props } }` 浅拷贝后转交 `window.plausible`，**不附加**时间戳、URL 参数、用户标识或任何上下文；页面 URL/来源由 Plausible 脚本按既有口径自动附带，本次未新增。

### 4.2 禁止项逐条核查

| 禁止项 | 静态结论 | 依据 |
| --- | --- | --- |
| 价格 / 金额 / 套餐 / 优惠 | 未上报；代码与注释中亦无价格文案 | 3 处调用点均为纯枚举字面量 |
| 知识卡标题、正文、`source` | 未上报 | `openCard()` 只传两个固定字符串，未传 `item.title`/`item.content` |
| 用户提问 / 主诉 / 对话文本 | 未上报 | `send()` 中的 `text`、`reply`、`messages` 均未进入 props |
| 个人健康信息（症状、舌脉、体质、辨证草稿） | 未上报 | `report`、`complaint`、`answer` 均未进入 props |
| 用户标识（id / 手机 / 邮箱 / token） | 未上报 | 无 `item.id`、无 `consultation.value.id` 进入 props |
| 自由文本字段 | 未上报（当前调用点） | 但类型层 `Record<string, string | number | boolean>` 未禁止，见 D2 |

### 4.3 残余风险

`TrackedEventProps` 允许任意 `string | number | boolean` 值。当前 3 个调用点都只传固定枚举，**当下无泄露**；但未来新增调用点若误传 `item.title` 或 `text`，类型系统不会拦截。建议后续任务（不在本次写权限内）把 props 收敛为联合类型，或在 `trackEvent` 内加枚举校验。

## 5. 既有内容与交互未回归核查（静态比对）

### 5.1 `/`（`Landing.vue`）

| 原有元素 / 交互 | 是否保留 | 说明 |
| --- | --- | --- |
| `landing-nav`：品牌、`seal`、「仲景经方」与副标题 | 保留 | template 未改 |
| 「← 药膳小镇」按钮 | 保留 | 仅在处理函数内新增一行上报 |
| 「登录」`router.push('/login')`、「开始使用」`router.push('/register')` | 保留 | 未接线、未改动 |
| Hero 区文案与「注册并开始」「已有账号」按钮 | 保留 | 未改 |
| `feature-grid` 四项（多轮问诊/舌脉体质/经方知识/图谱与安全） | 保留 | `features` 数组未改 |
| `landing-boundary`「使用边界」段落 | 保留 | 未改 |
| 跳转目标语义 `VITE_TOWN_URL || '/town'` → `/town/` | 保留 | `townUrl` 计算未改 |

### 5.2 知识与对话页面

| 页面 | 原有内容 / 交互 | 是否保留 | 说明 |
| --- | --- | --- | --- |
| `/knowledge` | 关键词检索、类型筛选、`@keyup.enter="search"` | 保留 | 未改 |
| `/knowledge` | 列表项点击 → 选中并清空 `pathResult` | 保留 | 语义等价地抽到 `openCard()` |
| `/knowledge` | 详情卡片（标题/内容/版本/证据来源） | 保留 | 未改 |
| `/knowledge` | `showGraph()` 关联图谱、终点选择、`findPath()` 最短路径、未找到提示 | 保留 | 未接线、未改 |
| `/consultation` | 草稿 `localStorage` 持久化（`tcm_consultation_draft_v1`）与 `watch` | 保留 | 未改 |
| `/consultation` | `start()` 开始问诊、`send()` 发送、`complete()` 生成草稿、`newConsultation()` | 保留 | 仅 `send()` 内新增一行上报 |
| `/consultation` | `load()` 历史记录、错误态与重试、急症提示 | 保留 | 未接线、未改 |

结论（静态）：三个视图的模板结构与业务逻辑均未见删除或改写，改动为「新增一行上报」与「把内联点击表达式抽成具名函数」两类最小侵入变更。**运行时/浏览器层的未回归未验证**（见第 7 节）。

### 5.3 构建期注入链路

`clinic/frontend/scripts/inject-analytics.mjs` 未被本次改动触及，仍保留幂等判断（`html.includes('plausible')` / `html.includes('cloudflareinsights')`）与 `</head>` 锚点注入。`analytics.ts` 的注释明确「本模块不自建 `<script>`」——与注入脚本的加载职责不冲突、不产生重复加载。

## 6. 真实浏览器观测两条事件的复现步骤（本报告未执行）

> 以下为**复现步骤与观测点**，不是已验证结果。执行者需自行填写 6.6 的实际结果。

### 6.0 前置条件

1. 构建/预览环境已配置 `PLAUSIBLE_DOMAIN`（否则页面无 Plausible 脚本，事件只进队列，后台无数据——此时按 6.5 记录为「未配置，无数据」，**不得**记为已验证）。
2. 明确当前 `VITE_TOWN_URL` 取值（`Landing.vue` 默认 `/town`），保证点击后确有导航发生。
3. 使用无痕窗口，避免缓存与历史脚本干扰；DevTools 打开 Network 并勾选 **Preserve log（保留日志）**——因为 `use` 之后页面立即跨文档跳转，不勾选会丢失请求。

### 6.1 观测点清单

| 观测点 | 位置 | 预期 |
| --- | --- | --- |
| O1 | Console：`typeof window.plausible` | `"function"`（脚本已加载）或带 `q` 的函数（仅队列） |
| O2 | Network 过滤 `api/event` | 一条发往 `https://plausible.shipsolo.io/api/event` 的请求（通常为 POST，脚本可能走 `sendBeacon`） |
| O3 | 请求体（Payload / 解码后的 `p` 字段） | 事件名 `use` / `fun:result`；props 为 `{"surface":...,"target":...}` |
| O4 | Console：`window.plausible.q` | 通道未就绪时可见累积的入队条目 |

### 6.2 观测 `use`（`/` 进入小镇）

1. 打开 `/`，等待页面渲染完成（`.landing-nav` 可见）。
2. 确认 O1：`typeof window.plausible`。
3. 清空 Network 请求列表（保留日志保持勾选）。
4. 点击右上角「← 药膳小镇」。
5. 页面跳转到 `/town/`；在 Network 中回看跳转前的请求。
6. 断言 O2：存在一条 `api/event` 请求；O3：事件名 `use`，props 为 `{"surface":"landing","target":"town"}`。
7. 断言**只出现一次** `use`（刷新后重新进入 `/` 不应自动产生 `use`——本实现未在挂载期上报）。

### 6.3 观测 `fun:result`（打开已审核知识卡）

1. 登录后打开 `/knowledge`，等待列表加载。
2. 清空 Network。
3. 点击列表第一条知识卡。
4. 断言：详情区渲染出标题/内容/证据来源（**原有交互正常**）。
5. 断言 O2/O3：一条 `api/event`，事件名 `fun:result`，props `{"surface":"knowledge","target":"knowledge_card"}`。
6. 对照观测点：再点同一张卡应再产生一条（每次打开即一次结果）；点「检索」「查看关联图谱」「查询最短路径」**不应**产生 `api/event`。

### 6.4 观测 `fun:result`（一次对话回复）

1. 打开 `/consultation`，输入主诉点「开始问诊」（此步**不应**上报）。
2. 清空 Network。
3. 在输入框回答上一个问题并点「发送」。
4. 断言：assistant 回复气泡出现（**原有交互正常**）。
5. 断言 O2/O3：一条 `api/event`，事件名 `fun:result`，props `{"surface":"consultation","target":"consultation_reply"}`。
6. 断言：点「生成草稿」`complete()` **不**产生 `fun:result`；刷新触发 `load()` **不**产生 `fun:result`；断网/改错接口使请求失败时 **不**产生 `fun:result`。

### 6.5 通道未配置时的降级观测

若页面无 Plausible 脚本：

1. Console 执行 `window.plausible && window.plausible.q`，点击「← 药膳小镇」后应看到队列长度增加。
2. Network 中**无** `api/event` 请求。
3. 记录为「通道未配置，事件已入队，后台无数据」——属未验证项，不得计为已上线。

### 6.6 执行记录（留空待填，本报告不代填）

| 用例 | 预期 | 实际 | 结论 |
| --- | --- | --- | --- |
| 6.2 `use` | 1 条 `api/event`，props 固定枚举 | 待填 | 待填 |
| 6.3 `fun:result` / knowledge | 1 条，`knowledge_card` | 待填 | 待填 |
| 6.4 `fun:result` / consultation | 1 条，`consultation_reply` | 待填 | 待填 |
| 6.4 反例（complete/load/失败） | 0 条 | 待填 | 待填 |
| 6.5 未配置降级 | 队列增长、无请求 | 待填 | 待填 |

## 7. 已验证项 / 未验证项

### 7.1 已验证（源码静态、确定性结论；未运行代码）

1. 运行时事件名白名单恰为 `use` 与 `fun:result`，其他名称在发送前被丢弃。
2. 仓库内新增埋点调用点 3 处，事件名 2 个，无第三个事件名、无页面浏览类自定义事件。
3. `use` 在「进入小镇」点击处理内、导航赋值之前同步调用，单次点击一次。
4. `fun:result` 在「打开知识卡」与「收到对话回复」两个时刻触发；空回复、请求失败、`start`/`complete`/`load` 均不触发。
5. 三处 props 均为固定枚举字符串，代码中不存在价格文案、卡片正文、用户提问、健康信息或用户标识的外发路径。
6. 三个视图的原有模板元素与业务函数在静态阅读下均存在且语义未变；`inject-analytics.mjs` 未被改动。
7. 上报函数同步返回、内部 try/catch 静默降级，`window` 缺失时直接 return，不阻塞交互。

### 7.2 未验证（本报告明确不作为通过项）

1. **真实浏览器中是否产生 `api/event` 请求**：未执行第 6 节步骤。
2. **`use` 请求在跨文档跳转时是否成功送达**：`window.location.href` 赋值的瞬间页面卸载，请求能否发出取决于 Plausible 脚本的送达策略与脚本是否已加载（见 D3）。
3. **`/knowledge` 是否只返回已审核条目**：需服务端/接口确认；若返回未审核条目，`fun:result` 的「已审核知识卡」前提不成立。
4. **`PLAUSIBLE_DOMAIN` 是否在生产构建中配置**：未核查部署环境变量；未配置则后台无数据。
5. **`VITE_TOWN_URL` 的生产取值**与 `/town/` 可达性：未核查（`Landing.vue` 默认 `/town`，`TownPortal.vue` 默认 `127.0.0.1:5173`，两者默认值不一致）。
6. **`vite build` 是否通过**：由 CI 执行，本报告不代答、不自报。
7. **「来访 9 次、use 0、fun:result 0」** 来自策划 brief，本报告未复核任何分析后台。

## 8. 缺陷与待确认项（只记录，不修改其他任务的实现文件）

> 本节只做问题登记与定位。按任务边界，`clinic/frontend/**` 不属本任务写权限，故不提出代码改动。

| 编号 | 级别 | 问题 | 定位 | 建议（由对应实现任务决定） |
| --- | --- | --- | --- | --- |
| D1 | 中 | 「已审核知识卡」前提未证实：前端无可见审核过滤，`isApprovedCard()` 对 `undefined/null` 返回 `true`，且判定为**黑名单式**——不在 `['','0','draft','pending','reviewing','unreviewed','rejected','false']` 中的任意状态字符串（如 `pending_review`）都会被判为通过 | `Knowledge.vue` → `isApprovedCard()`、`openCard()` | 确认 `/knowledge` 服务端过滤；若不能保证，改为白名单式判定或标注为已知偏差 |
| D2 | 低 | 契约与实现命名/类型不一致：`lib/analytics.ts` vs 契约的 `utils/analytics.ts`；`trackEvent` vs `trackGrowthEvent`；props 类型为 `Record<string, string|number|boolean>`，类型层不阻止传入文本/id | `lib/analytics.ts` 顶部导出；契约第 4 节 | 更新契约文档或在后续任务中收紧类型 |
| D3 | 中 | 跨文档跳转丢失上报风险：`use` 上报后立即 `window.location.href` 跳转到另一应用（`/town/`），若脚本未就绪仅入队，则队列可能随页面卸载丢弃 | `Landing.vue` → `backToTown()` | 以第 6.2 步真机验证；必要时由实现任务评估 `sendBeacon`/脚本预加载策略 |
| D4 | 低 | `resolveReporter()` 会向宿主写入 `window.plausible` 队列桩；若未来同页存在第二套加载器，需依赖 `script[data-domain=...]` 查重（现状不冲突） | `lib/analytics.ts` → `resolveReporter()` | 后续新增加载逻辑时必须复用同一 guard |
| D5 | 低 | 非通过状态下点击知识卡仍会渲染详情，只是不上报——计数与用户可见行为存在差异，需产品确认是否期望 | `Knowledge.vue` → `openCard()` | 产品口径确认 |
| D6 | 信息 | 「一次对话回复」当前定义为医馆问诊 `Consultation.vue send()`；若产品口径指小镇 NPC 对话（`ai-town/`），则当前接线不覆盖该路径 | 契约第 9 节第 4 条 | 需产品确认；若属后者应另开任务 |

## 9. 对验收口径的逐条对照

| 验收项 | 本报告对应章节 | 状态 |
| --- | --- | --- |
| 覆盖 `use` 与 `fun:result` 的触发时机、事件名白名单与字段最小化核查结论 | 第 2、3、4 节 | 已完成（静态）；浏览器层见 7.2 |
| 给出真实浏览器观测两条事件的逐步复现路径与观测点 | 第 6 节 | 已给出步骤；**未执行** |
| 记录首页与知识/对话页面既有内容、交互未回归的核查结果 | 第 5 节 | 已完成（静态比对）；运行时未回归未验证 |
| 不声称任何提交、预览、部署或上线已完成 | 第 0 节与本文件头声明 | 满足 |

## 10. 文档性质声明

- 本文件为**评审记录**，不是上线证明，也不是验收通过通知。
- 本文件写成时：未执行构建、未执行 lint/单测、未打开浏览器、未访问分析后台、未做任何预览或部署动作。
- 「已验证」一律指**对给定快照 `ee0b817ac8b9` 的源码静态阅读**；任何运行时事实以第 6 节复现结果与 CI 记录为准。
- 本文件不包含价格、金额、套餐或优惠信息，也不包含任何用户健康文本。
