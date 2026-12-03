# 增长事件契约：use / fun:result（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 涉及页面：站点根路径 `/` → `clinic/frontend/src/views/Landing.vue`
- 基准提交：`ee38f0181b8703ed22951bfe61e166812c5ed98f`
- 文档性质：**事件契约与证据口径**，只读静态分析的产物。本文件不声明任何事件已上线、已预览、已部署或已在真实浏览器中验证；第 5 节给出的是「可观测证据应当长什么样」，不是已取得的观测结果。
- 事件范围：**只有 `use` 与 `fun:result` 两条事件**；不新增第三个事件名，不新增其他埋点。
- 内容边界：本文件**不涉及价格**——不含价格、金额、套餐、优惠、支付相关字段与文案。

## 0. 结论速览

| 项 | 结论 | 证据等级 |
| --- | --- | --- |
| 上报唯一出口 | `clinic/frontend/src/lib/analytics.ts` → `trackEvent(name, props)`，白名单 `ALLOWED_EVENTS = ['use', 'fun:result']` | 本次已读源码（静态） |
| 统计通道 | 自托管 Plausible 自定义事件 `window.plausible(name, { props })`；ai-town 侧由 `ai-town/src/components/Analytics.tsx` 的 `AnalyticsScripts()` 兜底加载脚本 | 本次已读源码（静态） |
| 不可用通道 | Cloudflare Web Analytics 只承载页面浏览/性能，不能承载自定义事件 | 仓库既有口径 |
| `use` 触发点 | `clinic/frontend/src/views/Landing.vue` → `backToTown()`，`window.location.href` 赋值之前 | 本次已读源码（静态） |
| `fun:result` 触发点 1 | `clinic/frontend/src/views/Knowledge.vue` → `openCard(item)`，受 `isApprovedCard(item)` 门控 | 本次已读源码（静态） |
| `fun:result` 触发点 2 | `clinic/frontend/src/views/Consultation.vue` → `send()`，assistant 消息入列之后且回复非空 | 依据同批 QA 报告（`qa-report.md` §3.3）；该文件不在本任务读取范围内，未在本次读取中复核 |
| 小镇对话流 | `ai-town/src/components/Messages.tsx` 的 `Messages({...})` **未接线**（无任何 `trackEvent` 调用） | 本次已读源码（静态） |
| 浏览器可观测性 | **未验证**：本文件只定义证据形式与复现步骤，未执行 | — |

## 1. `/` 到小镇的真实交互链路

### 1.1 本次已读的源码链路

1. `/` → `clinic/frontend/src/views/Landing.vue`
   - 元素：`.landing-nav-actions` 内 `<el-button text @click="backToTown">← 药膳小镇</el-button>`（模板原文使用双引号绑定，此处仅为描述）
   - 函数：`<script setup lang="ts">` 中的 `function backToTown()`
   - 现状（已读）：先调用 `trackEvent('use', { surface: 'landing', target: 'town' })`，再执行 `window.location.href = townUrl + '/'`
   - 目标计算：`const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')` → 默认拼出 `/town/`
2. `/town` → `clinic/frontend/src/views/TownPortal.vue`
   - `openTown()`（「进入小镇」与「定制我的家乡」共用）：`window.location.href = townUrl + '/'`，此处 `townUrl = VITE_TOWN_URL || 'http://127.0.0.1:5173'`
   - `openClinic()`：「前往经方医馆」→ `/clinic`
   - 已读：该文件**没有**任何 `trackEvent` 调用
3. 小镇应用（ai-town）：统计脚本由 `ai-town/src/components/Analytics.tsx` 的 `AnalyticsScripts()` 兜底加载，`PLAUSIBLE_DOMAIN` 默认 `healgardens.com`、`PLAUSIBLE_SRC` 默认 `https://plausible.shipsolo.io/js/script.js`，查重条件为 `script[data-domain=…]`；该组件本身不发送任何自定义事件。

### 1.2 契约决定：`use` 只接在 `backToTown()` 上

- 策划要求在 `/` 上把「进入小镇」接到真实交互，因此唯一接线点是 `Landing.vue` 的 `backToTown()`。
- `TownPortal.vue` 的 `openTown()`（按钮文案同样为「进入小镇」）**有意不接线**：它与 `backToTown()` 属同一段连续导航，两处都记会让一次「进入小镇」产生两条 `use`，直接污染漏斗分母。这是决定，不是遗漏。
- `openClinic()`（前往经方医馆）不属于「进入小镇」，不接线。
- 跨文档跳转前必须同步入队：`trackEvent()` 同步返回、内部吞掉异常，不阻塞 `window.location.href`；`use` 只记录点击动作，不依赖跳转是否成功。
- 环境注意：`Landing.vue` 默认目标 `/town`、`TownPortal.vue` 默认目标 `http://127.0.0.1:5173`，两者默认值不一致，部署必须显式配置 `VITE_TOWN_URL`。

## 2. 上报唯一出口与通道

`clinic/frontend/src/lib/analytics.ts`（已读）：

- `const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']`；`trackEvent(name, props)` 第一行即 `if (!ALLOWED_EVENTS.includes(name)) return` → 非白名单事件名在触达 `window.plausible` 之前被丢弃，不发出任何数据（含 props）。
- `export type TrackedEventName = 'use' | 'fun:result'`；`TrackedEventProps = Record<string, string | number | boolean>`。`trackEvent` 形参为 `string`，事件名由运行时白名单兜底（类型层不拦截，见 §8 D2）。
- `resolveReporter(host)`：`window.plausible` 已是函数则直接复用；否则安装 Plausible 官方队列桩（`q` 数组），脚本加载后自动冲刷；不会重复安装桩。
- 降级：无 `window`（SSR/构建期）直接 return；调用异常静默吞掉，不阻塞交互、不向调用方抛错。
- 本模块**不自建 `<script>`**：加载职责仍在构建期注入脚本与 `ai-town/src/components/Analytics.tsx`；`PLAUSIBLE_DOMAIN` 未配置时页面无脚本，事件只能进队列，后台无数据（属「未配置即无数据」）。

通道对照：自托管 Plausible 能承载自定义事件；Cloudflare Web Analytics 只有页面浏览与性能指标，不能用来验证本契约。

## 3. 事件契约（名称、触发时机、必需字段）

| 事件名 | 触发时机 | 触发次数 | 必需字段 |
| --- | --- | --- | --- |
| `use` | `/` 页 `Landing.vue` 的 `backToTown()` 内，点击「← 药膳小镇」后、`window.location.href` 赋值之前 | 每次点击 1 次 | `surface = 'landing'`、`target = 'town'` |
| `fun:result` | ① 打开一张已审核知识卡：`Knowledge.vue` 的 `openCard(item)` 内，`isApprovedCard(item)` 为真时 | 每次打开 1 次 | `surface = 'knowledge'`、`target = 'knowledge_card'` |
| `fun:result` | ② 一次对话回复完成并展示：`Consultation.vue` 的 `send()` 内，assistant 消息入列之后且回复非空时 | 每次回复 1 次 | `surface = 'consultation'`、`target = 'consultation_reply'` |

共同约束：

1. 事件名只有 `use` 与 `fun:result` 两个，**不新增第三个事件名**。
2. 字段值只能是上表的固定枚举字符串；不透传知识卡标题/正文/`source`、用户提问、对话文本、任何 id 或自由文本。
3. 一次「拿到结果」只记一次；同一 `click` 只调一次，键盘触发与点击触发不叠加。
4. 结果未产生时不触发：请求失败、回复为空、条目未通过审核 → 均不上报。
5. 只在真实用户交互路径触发，不在挂载/生命周期中自动触发（本实现未在 `onMounted` 上报 `use`）。

## 4. 触发点文件路径与函数名（与仓库逐一对应）

| 事件 | 仓库路径 | 函数 | 触发语句/位置 | 证据等级 |
| --- | --- | --- | --- | --- |
| `use` | `clinic/frontend/src/views/Landing.vue` | `backToTown()` | `trackEvent('use', { surface: 'landing', target: 'town' })`，位于 `window.location.href = townUrl + '/'` 之前 | 本次已读源码（静态） |
| `fun:result` | `clinic/frontend/src/views/Knowledge.vue` | `openCard(item)` | `selected.value = item` → `pathResult.value = null` → `if (isApprovedCard(item)) trackEvent('fun:result', { surface: 'knowledge', target: 'knowledge_card' })` | 本次已读源码（静态） |
| `fun:result` | `clinic/frontend/src/views/Consultation.vue` | `send()` | assistant 消息 `push` 之后、`finally` 之前，回复非空时 `trackEvent('fun:result', { surface: 'consultation', target: 'consultation_reply' })` | 依据同批 QA 报告；**本任务未读取该文件，未复核** |
| 通道（不发事件） | `clinic/frontend/src/lib/analytics.ts` | `trackEvent(name, props)`、`resolveReporter(host)` | 白名单 + 队列降级 | 本次已读源码（静态） |
| 通道（不发事件） | `ai-town/src/components/Analytics.tsx` | `AnalyticsScripts()` | 按 `data-domain` 查重后加载 Plausible 脚本 | 本次已读源码（静态） |
| 范围外（未接线） | `ai-town/src/components/Messages.tsx` | `Messages({...})` | 渲染对话消息/正在输入/目的地按钮，**无** `trackEvent` 调用 | 本次已读源码（静态） |

确定性复查锚点（供 CI/人工复跑，本次未执行）：

```bash
grep -Rn 'trackEvent(' clinic/frontend/src
grep -Rn 'fun:result' clinic/frontend/src
```

预期：`trackEvent(` 仅出现在 `lib/analytics.ts`（定义与内部转交）与上述三个视图；事件名字面量集合恰为 `{use, fun:result}`。

`isApprovedCard(item)` 的判定细节（已读）：`review_status`/`status` 为 `undefined`/`null` 时视为通过；布尔取原值；数字取 `> 0`；其余字符串不在黑名单 `['', '0', 'draft', 'pending', 'reviewing', 'unreviewed', 'rejected', 'false']` 内即视为通过。因此「已审核知识卡」的前提依赖 `/knowledge` 接口在服务端只返回已审核条目（未证实，见 §8 D1）。

## 5. 可观测证据口径（真实浏览器交互 + 事件记录）

原则：每条证据必须同时包含**交互半段（用户做了什么、界面发生了什么）**与**事件记录半段（Network/队列中出现什么）**；只有代码里有那一行不算浏览器可观测证据；未执行就不填，不得记为已验证；不得用页面浏览或 Cloudflare 后台读数替代。

### 5.1 `use` —— `/` 进入小镇

- 交互证据：无痕窗口打开 `/`，DevTools Network 勾选 **Preserve log**，点击右上角「← 药膳小镇」，页面跳转到 `/town/`（可截屏导航前后）。
- 事件记录：Network 过滤 `api/event`，存在一条发往 `https://plausible.shipsolo.io/api/event` 的请求（POST 或 `sendBeacon`），解码后事件名为 `use`，props 为 `surface=landing`、`target=town`。
- 通道证据：Console 中 `typeof window.plausible` 为 `function`（脚本已加载）。
- 负样本：进入/刷新 `/` 本身不产生 `use`；在 `/town` 点「进入小镇」「定制我的家乡」不产生 `use`。
- 已知风险：`use` 后立即跨文档跳转，若脚本未就绪仅入队，队列可能随卸载丢弃（见 §8 D3）——不勾选 Preserve log 会导致误判为「无请求」。

### 5.2 `fun:result` —— 打开一张已审核知识卡

- 交互证据：登录后打开 `/knowledge`，等待列表加载，点击列表一项，详情区渲染标题/内容/版本/证据来源（原有交互正常）。
- 事件记录：一条 `api/event`，事件名 `fun:result`，props 为 `surface=knowledge`、`target=knowledge_card`。
- 负样本：点击「检索」、类型筛选、`查看关联图谱`、`查询最短路径`、未找到路径提示 → 0 条。
- 对照：再次点击同一张卡应再产生一条（每次打开即一次结果）。

### 5.3 `fun:result` —— 一次对话回复

- 交互证据：打开 `/consultation`，输入主诉点「开始问诊」（此步不应上报），随后回答上一个问题并发送，assistant 回复气泡出现（原有交互正常）。
- 事件记录：一条 `api/event`，事件名 `fun:result`，props 为 `surface=consultation`、`target=consultation_reply`。
- 负样本：`start()`（开场提问）、`complete()`（生成辨证草稿）、`load()`（刷新/加载历史）、请求失败或回复为空 → 0 条。
- 证据等级：该页面不在本任务读取范围内，上述触发点取自同批 QA 报告的静态结论，需在该文件可读时复核（见 §8 D2）。

### 5.4 通道未配置时的降级观测

- 页面无 Plausible 脚本时：Console 中 `window.plausible.q` 的长度随上述交互增长，Network 无 `api/event` 请求。
- 结论只能记为「通道未配置，事件仅入队，后台无数据」，不得计为上线或验收通过。

### 5.5 证据留档表（由执行者填写，本文件不代填）

| 用例 | 交互证据 | 事件记录 | 环境（URL / VITE_TOWN_URL / PLAUSIBLE_DOMAIN / 时间） | 结论 |
| --- | --- | --- | --- | --- |
| 5.1 `use` | 待填 | 待填 | 待填 | 待填 |
| 5.2 `fun:result` / knowledge | 待填 | 待填 | 待填 | 待填 |
| 5.3 `fun:result` / consultation | 待填 | 待填 | 待填 | 待填 |
| 5.2–5.3 负样本 | 待填 | 待填 | 待填 | 待填 |
| 5.4 未配置降级 | 待填 | 待填 | 待填 | 待填 |

允许的证据形式：截图 + 请求体文本或 HAR + 环境说明（URL、变量配置、时间戳、浏览器版本）。不接受「代码里有这一行」替代浏览器可观测性。

## 6. 字段与隐私边界（含价格禁列）

允许上报：事件名、`surface`、`target`（固定枚举）。Plausible 自动附带的页面 URL 与来源属既有口径，本次未新增。

禁止上报：

- **价格、金额、套餐、优惠、支付相关信息**；
- 知识卡标题、正文、`source`；
- 用户提问、主诉、症状、舌脉、体质、问诊或辨证草稿；小镇 NPC 对话文本；
- 用户标识（id、手机号、邮箱、token）；
- 任何自由文本字段或来源页 raw query。

类型层提示：`TrackedEventProps = Record<string, string | number | boolean>` 不阻止传入自由文本，当前 3 个调用点都只传固定枚举字符串，最小化依赖调用点纪律（见 §8 D2）。

## 7. 声明：只这两条事件，不新增其他埋点，不涉及价格

- 本契约覆盖范围内的事件名**只有** `use` 与 `fun:result`；不新增第三个事件名，不新增页面浏览类自定义事件，不改动既有页面浏览口径。
- `lib/analytics.ts` 的白名单在发送前丢弃非白名单事件名，是「不新增其他埋点」的运行时保障。
- 明确不接线清单：

| 位置 | 交互 | 是否接线 |
| --- | --- | --- |
| `clinic/frontend/src/views/TownPortal.vue` | `openTown()`（进入小镇 / 定制我的家乡）、`openClinic()`（前往经方医馆） | 否 |
| `clinic/frontend/src/views/Knowledge.vue` | `search()`、类型筛选、`showGraph()`、`findPath()` | 否 |
| `clinic/frontend/src/views/Consultation.vue` | `start()`、`complete()`、`load()` | 否 |
| `ai-town/src/components/Messages.tsx` | 消息流渲染、正在输入、对话目的地跳转按钮 | 否 |
| `clinic/frontend/src/views/Landing.vue` | 「登录」「开始使用」「注册并开始」「已有账号」 | 否 |

- 本文件内容**不含价格**；接线点代码与注释亦不得写入价格文案。
- 若产品口径中的「一次对话回复」指小镇 NPC 对话（`ai-town/src/components/Messages.tsx`）而非医馆问诊，则当前接线不覆盖该路径，需另开任务（见 §8 D5）。

## 8. 未决与风险

| 编号 | 级别 | 问题 | 定位 | 备注 |
| --- | --- | --- | --- | --- |
| D1 | 中 | 「已审核知识卡」前提未证实：前端无可见审核过滤，`isApprovedCard()` 对 `undefined`/`null` 返回 `true`，且为黑名单式判定 | `Knowledge.vue` → `isApprovedCard()` / `openCard()` | 需确认 `/knowledge` 服务端是否只返回已审核条目；不能保证时应标注为已知偏差 |
| D2 | 低 | 契约早期版本写的 `clinic/frontend/src/utils/analytics.ts` / `trackGrowthEvent` 与仓库实际不符；实际出口为 `lib/analytics.ts` / `trackEvent`，props 类型为 `Record<string, string|number|boolean>`，类型层不阻止传入文本或 id | `lib/analytics.ts` 顶部导出；本文件 §3、§4 | 本文件已按实际路径/命名更正；类型收敛另开任务 |
| D3 | 中 | 跨文档跳转丢失上报风险：`use` 上报后立即跳转到另一应用（`/town/`），脚本未就绪时仅入队，队列可能随页面卸载丢弃 | `Landing.vue` → `backToTown()` | 以 §5.1 真机验证；必要时由实现任务评估 `sendBeacon`/脚本预加载 |
| D4 | 低 | `resolveReporter()` 会向宿主写入 `window.plausible` 队列桩，未来若出现第二套加载器需复用 `script[data-domain=…]` 查重 | `lib/analytics.ts` → `resolveReporter()` | 现状不冲突 |
| D5 | 信息 | 「一次对话回复」当前按医馆问诊 `Consultation.vue` 的 `send()` 定义；小镇 NPC 对话（`ai-town/src/components/Messages.tsx`）未接线 | 本文件 §4、§7 | 若产品口径指小镇对话，需另开任务并扩展读取范围 |
| D6 | 信息 | `Consultation.vue` 不在本任务读取范围内，其触发点证据等级为「依据 QA 报告」，未经本次读取复核 | 本文件 §0、§4、§5.3 | 后续任务读取该文件时复核并回填 |
| D7 | 信息 | brief 中的「来访 9 次、use 0、fun:result 0」来自策划记录，本文件未复核任何分析后台 | — | 不在本任务范围 |

## 9. 文档性质声明

- 本文件是**事件契约与证据口径**，不是上线证明，也不是验收通过通知。
- 本文件写成时：未运行 `vite build`、未运行 lint/单测、未打开浏览器、未访问分析后台，未做任何提交、预览或部署动作。
- 「本次已读源码」= 对 `ee38f0181b8703ed22951bfe61e166812c5ed98f` 快照内被读取文件内容的静态阅读；「依据 QA 报告」= 引用 `docs/shipsite/changes/2026-12-03-growth-plan/qa-report.md` 的静态结论，未在本次读取中复核。
- 任何运行时事实以 §5 的执行结果与 CI 记录为准。
- 本文件不涉及价格，不含任何用户健康文本。
