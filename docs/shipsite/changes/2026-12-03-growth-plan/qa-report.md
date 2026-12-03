# QA 报告：use / fun:result 确定性评审与浏览器可观测性证据（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 对应事件契约：`docs/shipsite/changes/2026-12-03-growth-plan/event-contract.md`（本任务同步为 v2「代码事实对齐版」）
- 评审快照（pinned base）：`1d1920fde87e161dc43fffca9a089bd82718aa25`
- 评审方式：**确定性静态评审**。逐项核对本轮加载到上下文中的文件内容，比对事件名、触发时机、props、调用点数量、页面结构与既有交互清单；结论可仅凭源码复核，不依赖运行时产物。
- 本轮未执行、本报告也不声称执行过：`vite build`、lint、单测、浏览器操作、DevTools 观测、分析后台查询、提交、预览、部署。
- 因此本报告**不声称**任何事件已在 Preview 或生产环境验证通过。第 9 节是「可执行步骤 + 观测记录表」；其中「本轮实际观测」列除静态可判定项外一律为「未执行」。

## 0. 结论速览

| # | 核查项 | 结论 | 证据 |
| --- | --- | --- | --- |
| 1 | 事件名集合（已读源码） | 通过：恰为 `use` 与 `fun:result`，无第三个事件名 | §2.3 |
| 2 | clinic 侧运行时白名单 | 通过：`ALLOWED_EVENTS = ['use','fun:result']`，其余名称在发送前丢弃 | §2.1 |
| 3 | `use` 触发时机（首页） | 通过（静态）：真实点击、导航赋值前同步调用，单次点击 1 条 | §3.1 |
| 4 | `use` 触发点数量 | 2 处（Landing、TownPortal），一次进入小镇旅程可能产生 2 条 → D1 | §3.2、§8 |
| 5 | `fun:result`（知识卡） | 通过（静态）：列表项点击 + `isApprovedCard` 门控，单次点击 1 条 | §3.3 |
| 6 | `fun:result`（对话回复） | 通过（静态，语义有偏差）：小镇 NPC 回复接线在 `Messages.tsx`，「非本人消息」即计数 → D2 | §3.4 |
| 7 | payload 与契约一致性 | 部分偏离：知识卡多出可选 `card_id`（D3）；小镇回复不带 props（D2） | §4 |
| 8 | 未新增其他埋点 | 通过（限于已读文件）：无第三个事件名、无新增页面浏览类事件；全仓级未复核 | §5 |
| 9 | 无价格内容 | 通过（已读页面源码）：无价格/金额/套餐/优惠/支付文案与字段 | §6 |
| 10 | 原有内容与交互未回退 | 通过（静态清单核对）：清单内元素与绑定均存在、语义未变 | §7 |
| 11 | 浏览器可观测性 | **未验证**：本轮无浏览器与 DevTools，未访问分析后台 | §9 |
| 12 | 预览 / 生产 / 上线 | **不作任何声明** | 全文 |

## 1. 范围与边界

### 1.1 本轮实际读取并评审的对象

1. `clinic/frontend/src/views/Landing.vue`（首页 `/`，「进入小镇」=`use`）
2. `clinic/frontend/src/views/TownPortal.vue`（`/town` 门户）
3. `clinic/frontend/src/views/Knowledge.vue`（知识卡 `fun:result`）
4. `clinic/frontend/src/lib/analytics.ts`（clinic 上报唯一出口）
5. `ai-town/src/components/Messages.tsx`（小镇对话回复 `fun:result`）
6. `ai-town/src/components/Analytics.tsx`（统计脚本加载与事件转交）
7. 本目录 `event-contract.md`、`qa-report.md`（旧版）

### 1.2 不在范围、因而不作结论

- `clinic/frontend/src/views/Consultation.vue`：旧版本报告称其 `send()` 接线 `fun:result`，且自述「未复核」。该文件本轮不可读，**旧结论已从本报告删除**；本报告不判断医馆问诊路径当前是否接线。
- `clinic/frontend/scripts/inject-analytics.mjs`：仅从 `analytics.ts` 顶部注释得知其存在，本轮未读，其行为未复核。
- ai-town 中渲染 `<Messages>` 的父组件、`MessageInput`、convex 侧消息写入逻辑：均未读，因此不判定会话入口选择器与消息落库时序。
- 部署环境变量（`VITE_TOWN_URL`、`PLAUSIBLE_DOMAIN` / `VITE_PLAUSIBLE_DOMAIN`）与分析后台数据：未核查。
- 全仓级埋点普查：本轮未执行 git grep，第 5 节的「无其他埋点」是**针对已读文件**的结论。

### 1.3 与旧版本报告的差异

- 旧版把「一次对话回复」记为 `Consultation.vue` 的 `send()`；本轮据实记录的是 `ai-town/src/components/Messages.tsx` 中的小镇 NPC 回复接线，旧结论作废。
- 旧版的触发函数名 `backToTown()` 与当前代码不符，当前为 `enterTown(target)`。
- 旧版把 `Messages.tsx` 记为「未接线」，当前代码已接线，该条作废。
- 旧版的基准提交与本报告不同；本报告只对应 `1d1920fd`。

## 2. 事件名与上报出口

### 2.1 clinic 侧唯一出口 `lib/analytics.ts`

```ts
const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']

export function trackEvent(name: string, props?: TrackedEventProps): void {
  if (!ALLOWED_EVENTS.includes(name)) return
  if (typeof window === 'undefined') return
  try {
    const reporter = resolveReporter(window as unknown as PlausibleHost)
    if (!reporter) return
    reporter(name, props ? { props: { ...props } } : undefined)
  } catch {}
}
```

结论（静态）：

- 非白名单事件名在触达 `window.plausible` **之前**被丢弃，props 一并丢弃，不发出任何数据。
- `resolveReporter()`：`window.plausible` 已是函数则直接复用；否则安装带 `q` 数组的队列桩并保留既有队列，脚本加载后冲刷，不重复安装。
- 无 `window`（SSR/构建期）直接 return；调用异常静默吞掉，不向调用方抛错、不阻塞交互。
- 本模块不自建 `<script>`（注释明确），加载职责在构建期注入脚本与 ai-town 的 `AnalyticsScripts()`。

### 2.2 ai-town 侧出口 `components/Analytics.tsx`

```ts
export const FUN_RESULT_EVENT = 'fun:result';

export function trackPlausibleEvent(event: string, props?: Record<string, string | number | boolean>) {
  if (typeof window === 'undefined') return false;
  const plausible = (window as unknown as { plausible?: PlausibleTracker }).plausible;
  if (typeof plausible !== 'function') return false;
  plausible(event, props ? { props } : undefined);
  return true;
}
```

结论（静态）：

- **无事件名白名单、无队列、无重试**；`window.plausible` 不是函数时返回 `false`，事件直接丢弃（D5、D6）。
- 注释声明「不排队补发」，因此失败/中断路径不会被事后误报；代价是脚本未就绪期间的事件静默丢失。
- `AnalyticsScripts()` 只按 `script[data-domain=…]` 查重后加载脚本，本身不发任何事件（不是埋点）。

### 2.3 已读文件内的全部埋点调用点

| # | 文件 | 触发函数 | 事件名 | props（实际） | 触发时刻 |
| --- | --- | --- | --- | --- | --- |
| 1 | `views/Landing.vue` | `enterTown(target)` | `use` | `surface=landing`、`target=target`（唯一调用点传 `town`） | 点击「← 药膳小镇」后、`window.location.href` 赋值前 |
| 2 | `views/TownPortal.vue` | `openTown()` | `use` | `surface=town-portal`、`target=town` | 点击「进入小镇」或「定制我的家乡」后、跳转前 |
| 3 | `views/Knowledge.vue` | `openCard(item)` | `fun:result` | `surface=knowledge`、`target=knowledge_card`，可选 `card_id=<number>` | 列表项点击后、`isApprovedCard(item)` 为真时 |
| 4 | `ai-town/.../Messages.tsx` | `useEffect`（回复上报） | `fun:result`（`FUN_RESULT_EVENT`） | 无 props | 会话中出现一条新消息：作者非本人、文本非空、未在基线/去重集合中 |

事件名字面量：clinic 侧仅 `'use'`、`'fun:result'`；ai-town 侧仅常量 `FUN_RESULT_EVENT = 'fun:result'`。**无第三个事件名。**

## 3. 触发时机与单次上报核查

### 3.1 `use` / 首页 `Landing.vue`

```ts
function enterTown(target: string) {
  trackEvent('use', { surface: 'landing', target })
  window.location.href = `${townUrl}/`
}
```

模板绑定：`.landing-nav-actions` 内 `<el-button text @click="enterTown('town')">← 药膳小镇</el-button>`（原文为双引号绑定，此处仅描述）。

结论（静态）：

1. 属真实用户点击，非挂载/渲染/路由变化触发；文件内无 `onMounted` 埋点。
2. 上报在导航赋值**之前**同步执行，`trackEvent` 同步返回并吞掉异常，不阻塞、不延迟跳转。
3. 同文件其他按钮（「登录」「开始使用」「注册并开始」「已有账号」）均走 `router.push`，**未接线**。
4. 单次点击只产生 1 条 `use`（单一 `@click`，无键盘/悬浮叠加）。
5. `use` 只记录点击动作，不依赖跳转是否成功。

### 3.2 `use` / 门户 `TownPortal.vue`（D1）

```ts
function openTown() {
  trackEvent('use', { surface: 'town-portal', target: 'town' })
  window.location.href = `${townUrl}/`
}
```

模板绑定：`<el-button type="primary" size="large" @click="openTown">进入小镇</el-button>` 与 `<el-button size="large" @click="openTown">定制我的家乡</el-button>` 共用同一函数。

结论（静态）：

1. 与 §3.1 构成**同一段连续导航**（`/` → `/town/` → 小镇应用），一次「进入小镇」旅程可能产生 **2 条 `use`**（`surface=landing` 与 `surface=town-portal`），漏斗分子偏大。
2. 两个语义不同的 CTA（「进入小镇」「定制我的家乡」）产生**完全相同**的 payload，无法区分意图。
3. `openClinic()`（「前往经方医馆」）未接线。
4. 该接线与 v1 契约「`TownPortal.openTown()` 有意不接线」的结论相反，登记为 D1。

### 3.3 `fun:result` / 知识卡 `Knowledge.vue`

```ts
function isApprovedCard(item:any){const status=item?.review_status??item?.status;if(status===undefined||status===null)return true;if(typeof status==='boolean')return status;if(typeof status==='number')return status>0;return !['','0','draft','pending','reviewing','unreviewed','rejected','false'].includes(String(status).toLowerCase())}
function openCard(item:any){selected.value=item;pathResult.value=null;if(!isApprovedCard(item))return;const cardId=Number(item?.id);trackEvent('fun:result',Number.isFinite(cardId)?{surface:'knowledge',target:'knowledge_card',card_id:cardId}:{surface:'knowledge',target:'knowledge_card'})}
```

结论（静态）：

1. 触发点是「点击列表项并打开详情」这一拿到结果的时刻；列表项绑定为 `@click="openCard(item)"`。
2. 单次点击只调一次；再次点击同一张卡会再记 1 条（每次打开＝一次结果），与契约口径一致。
3. 门控为**黑名单式**：`undefined`/`null` 视为已审核，未知状态字符串（如 `pending_review`）也视为通过，「已审核知识卡」的前提依赖 `/knowledge` 服务端过滤，仓库内不可证实（D4）。
4. `card_id` 仅在 `Number(item.id)` 为有限数值时出现；`Number('')` 与 `Number(null)` 均为 `0`，会产生无意义的 `card_id: 0`（D3）。
5. `search()`、类型筛选、`showGraph()`、`findPath()` 均未接线。

### 3.4 `fun:result` / 小镇对话回复 `Messages.tsx`

```ts
const seenReplyIds = useRef<Set<string>>(new Set());
const replyBaselineConversationId = useRef<string | null>(null);
useEffect(() => {
  if (messages === undefined) return;
  const conversationId = conversation.doc.id;
  if (replyBaselineConversationId.current !== conversationId) {
    seenReplyIds.current = new Set(messages.map((m) => m._id));
    replyBaselineConversationId.current = conversationId;
    return;
  }
  if (!humanPlayerId) return;
  for (const message of messages) {
    if (seenReplyIds.current.has(message._id)) continue;
    seenReplyIds.current.add(message._id);
    if (message.author === humanPlayerId) continue;
    if (!message.text || !message.text.trim()) continue;
    trackPlausibleEvent(FUN_RESULT_EVENT);
  }
}, [messages, humanPlayerId, conversation.doc.id]);
```

结论（静态）：

1. **基线机制**：切换到新会话时把当前全部消息 id 写入去重集合后 return，打开历史会话不产生事件。
2. **去重**：同一 `_id` 只处理一次，重渲染、滚动、`messages` 引用变化都不会重复计数。
3. **过滤**：跳过本人消息与空文本，自己发消息、流式失败未落库的路径不触发。
4. **语义偏差**：判据是「`author !== humanPlayerId`」，多人同场景时**其他真人玩家的消息也会触发** `fun:result`；且调用未传 props，无法按 `surface`/`target` 拆解（D2）。
5. **Hook 顺序**：该 `useEffect` 位于 `if (messages === undefined) return null` 之前，全部 hooks 在早退前调用，不存在条件调用 hook 的问题。
6. **未复核**：渲染 `<Messages>` 的父组件本轮不可读，无法排除同一会话被两个实例同时渲染导致同一条回复被记两次（每个实例各自维护基线），登记 D7。

## 4. payload 与契约一致性

| 事件 / 场景 | v1 契约要求 | 代码实际（本轮已读） | 判定 |
| --- | --- | --- | --- |
| `use` / 首页 | `surface=landing`、`target=town` | `surface=landing`、`target=target`，唯一调用点传 `town` | 一致 |
| `use` / 门户 | v1 明确「不接线」 | `surface=town-portal`、`target=town`，两个 CTA 共用 | **偏离（D1）** |
| `fun:result` / 知识卡 | `surface=knowledge`、`target=knowledge_card` | 同上，另可带 `card_id=<number>` | **偏离（D3）** |
| `fun:result` / 小镇回复 | v1 记为 `Consultation.vue` 且带 `surface=consultation`、`target=consultation_reply` | `trackPlausibleEvent(FUN_RESULT_EVENT)`，**无 props** | **偏离（D2）** |

事件名两层都收敛到 `use` / `fun:result`；v1 契约文档的触发点描述已与实现不符，本任务把 `event-contract.md` 同步为 v2（现状对齐 + 偏离清单），v1 的触发点段落作废（D9）。

## 5. 未新增其他埋点（核查与结论）

- 已读文件内 `trackEvent(` 调用点 3 处：`Landing.enterTown`、`TownPortal.openTown`、`Knowledge.openCard`；另有 `lib/analytics.ts` 内的定义与内部转交。
- 已读文件内 `trackPlausibleEvent(` 调用点 1 处：`Messages.tsx` 的回复 effect；另有 `Analytics.tsx` 内的定义。
- 未新增：页面浏览/曝光/滚动/输入框/按钮旁路事件；`AnalyticsScripts()` 只加载脚本、不发事件；`analytics.ts` 不自建 `<script>`，未新增注入逻辑。
- 已明确不接线：首页「登录」「开始使用」「注册并开始」「已有账号」；门户「前往经方医馆」；知识页 `search()`、类型筛选、`showGraph()`、`findPath()`；对话页「正在输入」提示与「结束交谈并前往…」按钮。
- 结论范围：仅覆盖已读文件。全仓复跑命令如下（**本轮未执行**，无 shell/git 工具）：

```bash
grep -Rn 'trackEvent(' clinic/frontend/src
grep -Rn 'trackPlausibleEvent(' ai-town/src
grep -Rn 'FUN_RESULT_EVENT' ai-town/src
grep -Rno "'use'\|fun:result" clinic/frontend/src ai-town/src
```

预期：clinic 侧命中 `lib/analytics.ts`（定义/转交）与 3 个视图；ai-town 侧命中 `components/Analytics.tsx`（定义）与 `components/Messages.tsx`（唯一调用点）；事件名字面量集合恰为 {use, fun:result}，无第三个名称。

## 6. 无价格内容（核查与结论）

- 已读的 4 个视图/组件与 2 个上报/统计模块中，未出现价格、金额、货币符号、套餐、优惠、折扣、支付、购买、订阅费用等文案或字段。
- `use` / `fun:result` 的 props 只有固定枚举（外加知识卡的可选内容主键 `card_id`），不含任何商业字段。
- 页面文案维持既有学习与边界表述（「使用边界」「不提供自动医疗诊断，不替代执业医师面诊」），未引入商业条款或价格信息。
- 说明：本目录文档中出现的「价格」字样仅存在于**禁止项清单**（声明不得上报/不得写入什么），不是面向用户的价格内容，也不是上报字段。
- 局限：本轮只读上述文件，未做全站文案扫描。

## 7. 原有内容与交互未回退（静态清单核对）

### 7.1 `/`（`Landing.vue`）

| 原有元素 / 交互 | 状态 | 说明 |
| --- | --- | --- |
| `landing-nav`：品牌、`seal`、仲景经方与副标题 | 存在 | 模板结构保留 |
| 「← 药膳小镇」按钮 | 存在 | 处理函数改为 `enterTown('town')`，跳转前新增一条上报 |
| 「登录」→ `/login`、「开始使用」→ `/register` | 存在 | 未接线、未改动 |
| Hero 文案与「注册并开始」「已有账号」 | 存在 | 未改动 |
| `features` 四项（多轮问诊 / 舌脉体质 / 经方知识 / 图谱与安全） | 存在 | 数组未改 |
| 「使用边界」段落 | 存在 | 未改 |
| 跳转目标 `townUrl + '/'`（默认 `/town/`） | 保留 | `townUrl` 计算未改 |

### 7.2 `/town`（`TownPortal.vue`）

三个按钮（进入小镇 / 定制我的家乡 / 前往经方医馆）、标题文案与「小镇 NPC 只使用已审核知识卡…」医疗免责提示均存在；`townUrl` 默认 `http://127.0.0.1:5173` 属既有配置（D8，需显式设 `VITE_TOWN_URL`）。

### 7.3 `/knowledge`（`Knowledge.vue`）

关键词输入、回车检索、类型下拉「全部类型」与 8 个选项、「检索」按钮、列表项点击、详情卡片（类型·版本、标题、内容、证据来源）「查看关联图谱」、终点选择、「查询最短路径」、未找到路径提示、路径长度标签全部存在；列表项点击的原有语义（选中并清空 `pathResult`）被原样搬进 `openCard()`，上报在其后追加。

### 7.4 小镇对话（`Messages.tsx`）

消息列表渲染与 `aria-live`、正在输入提示、对话提到的场景跳转按钮、输入框渲染条件（`humanPlayer && inConversationWithMe && active`）、滚动到底部逻辑均保留；新增仅为回复上报的 `useEffect` 与两个 `useRef`。

### 7.5 统计通道（`Analytics.tsx`）

脚本加载逻辑与 `script[data-domain=…]` 查重 guard 未变；仅新增 `FUN_RESULT_EVENT` 常量与 `trackPlausibleEvent` 转交函数。

### 7.6 方法学说明

本轮**未做** base..head 文本差异比对（无 git 工具）。因此「未回退」的含义是：上述清单内的元素与绑定在当前快照中**存在且语义未变**，不覆盖清单外元素的删除判断。

## 8. 缺陷与待确认项（只登记，本任务不修改实现文件）

| 编号 | 级别 | 问题 | 定位 | 影响 / 建议 |
| --- | --- | --- | --- | --- |
| D1 | 中 | 同一段导航存在两个 `use` 上报点，且两个 CTA 共用同一 payload | `TownPortal.vue` → `openTown()` / 模板 | 一次进入小镇旅程可能记 2 条 `use`；「定制我的家乡」不可区分。建议去掉门户处接线或拆分 `target` 值，由实现任务决定 |
| D2 | 中 | 小镇 `fun:result` 不带 props，且判据为「非本人消息」 | `Messages.tsx` → 回复 `useEffect` | 无法按 surface/target 拆解；多人同场景会把其他真人玩家的消息计为「拿到结果」。建议按 NPC playerId 集合过滤并补 props |
| D3 | 低 | `card_id` 进入 payload，`Number('')`/`Number(null)` 产生 `card_id: 0` | `Knowledge.vue` → `openCard()` | 超出「固定枚举 props」口径，需产品/隐私确认是否保留内容主键；建议同时避免 0 值 |
| D4 | 中 | `isApprovedCard()` 为黑名单式，`undefined`/`null` 视为已审核，未知状态被判通过 | `Knowledge.vue` → `isApprovedCard()` | 「已审核知识卡」前提依赖 `/knowledge` 服务端过滤，仓库内不可证实；需服务端确认或改白名单 |
| D5 | 中 | 事件丢失路径：clinic 跨文档跳转前入队后页面卸载；ai-town 脚本未就绪时 `trackPlausibleEvent` 直接返回 false 且不入队 | `Landing.vue` → `enterTown()`；`Analytics.tsx` → `trackPlausibleEvent()` | 事件可能静默缺失，必须在 9.1 / 9.4 中专门观察，不能以「代码里有这行」替代 |
| D6 | 信息 | ai-town 侧无事件名白名单，`trackPlausibleEvent(event)` 接受任意名称 | `Analytics.tsx` | 「不新增其他埋点」在 clinic 有运行时保障，在 ai-town 仅靠调用纪律；建议后续收敛为常量白名单 |
| D7 | 信息 | `<Messages>` 可能同时存在多个实例，各自维护基线与去重集合 | ai-town 父组件（本轮未读） | 同一条 NPC 回复有被计两次的可能；需在 9.4 观测「是否只有 1 条」或在可读范围内复核 |
| D8 | 信息 | 部署变量未核查；`Landing` 默认 `/town`、`TownPortal` 默认 `127.0.0.1:5173`，默认值不一致 | 两个视图顶部 `townUrl` | 验证环境须显式配置 `VITE_TOWN_URL`，否则跳转与上报都不可观测 |
| D9 | 信息 | v1 契约文档的触发点（`backToTown()`、`Consultation.vue`、`Messages` 未接线）与实现不符 | `event-contract.md` v1 | 本任务已同步为 v2，v1 触发点段落作废 |

## 9. 浏览器验证步骤与观测记录（本轮未执行）

### 9.0 前置条件与判读口径

- 环境：本机生产等价预览 `./dev.sh preview` → `http://127.0.0.1:8088/`（README 口径，本报告未启动该服务）；小镇侧需 Convex 可用（README：Ollama 可选，不可用时降级为知识库回退）。
- 配置：构建期须加载自托管 Plausible 脚本（`PLAUSIBLE_DOMAIN` / `VITE_PLAUSIBLE_DOMAIN`），并显式设置 `VITE_TOWN_URL`，否则两个视图默认目标不一致（D8）。
- 浏览器：Chrome / Edge 无痕窗口；DevTools → Network 勾选 **Preserve log**，过滤 `api/event`；Console 保持打开。
- 判读：请求体（Request Payload，或编码后的 `p` 参数）中 `n` 为事件名，`p` 为 props；脚本可能以 `sendBeacon` / POST 发送，Network 类型可能显示为 `ping`。
- 通用断言：每次真实交互**只**出现 1 条 `api/event`；页面加载、刷新、路由变化、筛选、图谱、路径查询均**不**产生 `api/event`。

### 9.1 用例 A：`use`（首页进入小镇）

1. 打开 `http://127.0.0.1:8088/`，等待导航区渲染。
2. Console 执行 `typeof window.plausible`，期望 `function`；若为 `undefined`，按 9.6 记为「通道未配置」，不得计为通过。
3. 清空 Network（保持 Preserve log），点击右上角「← 药膳小镇」。
4. 页面应跳转到 `/town/`；回看跳转前的请求。
5. 断言：1 条 `api/event`，`n=use`，`p` 为 `surface=landing`、`target=town`。
6. 负样本：先刷新 `/` 不做任何点击 → 0 条 `use`；点「登录」「开始使用」「注册并开始」「已有账号」→ 0 条 `use`。

- 预期 payload：`n=use`，`p={surface=landing, target=town}`
- 本轮实际观测：**未执行**（本轮运行环境无浏览器/DevTools，未访问分析后台）
- 判定：待执行

### 9.2 用例 B：`use`（门户页，暴露 D1 双计数）

1. 在 `/town`，清空 Network，点「进入小镇」→ 期望 1 条 `api/event`，`n=use`，`p` 为 `surface=town-portal`、`target=town`。
2. 返回 `/town`，点「定制我的家乡」→ 期望 1 条，payload 与上一步**完全相同**（D1 直接证据）。
3. 从 `/` 点「← 药膳小镇」再点「进入小镇」，保持 Preserve log → 期望观察到 **2 条** `use`（surface 分别为 landing、town-portal），记为漏斗口径问题。
4. 负样本：点「前往经方医馆」→ 0 条 `use`。
5. 若第 3 步只出现 1 条，说明其中一处未送达（可能是 D5 的队列丢失），必须如实记录而非判通过。

- 预期 payload：`n=use`，`p={surface=town-portal, target=town}`
- 本轮实际观测：**未执行**
- 判定：待执行

### 9.3 用例 C：`fun:result`（打开一张已审核知识卡）

1. 登录后打开 `/knowledge`，等待列表加载。
2. 清空 Network，点击列表任意一张卡。
3. 断言原有交互：详情区渲染标题、内容、版本、证据来源。
4. 断言事件：1 条 `api/event`，`n=fun:result`，`p` 为 `surface=knowledge`、`target=knowledge_card`；若该条目 id 为数值，`p` 额外含 `card_id=<number>`（D3）。
5. 再点同一张卡 → 期望再 1 条（每次打开＝一次结果）。
6. 负样本：点「检索」、改类型筛选、输入框回车、「查看关联图谱」、选择路径终点、「查询最短路径」、未找到路径提示 → 全部 0 条。

- 预期 payload：`n=fun:result`，`p={surface=knowledge, target=knowledge_card}`（可选 `card_id`）
- 本轮实际观测：**未执行**
- 判定：待执行

### 9.4 用例 D：`fun:result`（一次对话回复）

1. 进入小镇，与一个 NPC 开始交谈（会话入口选择器本轮未读取父组件，按实际 UI 操作，不在本报告臆造选择器）。
2. 等待会话面板渲染，清空 Network。
3. 发送一条自己的消息 → 期望 **0 条** `fun:result`（本人消息不计）。
4. 等待 NPC 回复气泡出现 → 期望 1 条 `api/event`，`n=fun:result`，**无 props**（D2 直接证据）。
5. 再发送并等待第二条回复 → 期望再 1 条（总 2 条）。
6. 负样本：切换到已有历史消息的会话 → 0 条（基线机制）；重新打开同一会话 → 0 条；断网使发送失败 → 0 条；空文本 → 0 条。
7. 额外观察（D7）：确认第 4 步只出现 1 条；若出现 2 条，记录为同一会话被两个 `Messages` 实例渲染。

- 预期 payload：`n=fun:result`，无 `p`
- 本轮实际观测：**未执行**
- 判定：待执行

### 9.5 观测记录表（本轮为空，执行者填写）

| 用例 | 预期 payload | 本轮实际观测 | 判定 |
| --- | --- | --- | --- |
| 9.1 `use` / 首页 | `use` + `surface=landing,target=town` | 未执行 | 待执行 |
| 9.2 `use` / 门户 | `use` + `surface=town-portal,target=town`；跨页期望 2 条 | 未执行 | 待执行 |
| 9.3 `fun:result` / 知识卡 | `fun:result` + `surface=knowledge,target=knowledge_card`（可选 card_id） | 未执行 | 待执行 |
| 9.4 `fun:result` / 对话回复 | `fun:result`，无 props | 未执行 | 待执行 |
| 9.1–9.4 负样本 | 0 条 | 未执行 | 待执行 |
| 9.6 通道未配置 | 见 9.6 | 未执行 | 待执行 |

### 9.6 通道未配置时的降级观测

- clinic 侧：`window.plausible` 应为带 `q` 的函数桩；点击「← 药膳小镇」后 `window.plausible.q.length` 增加（同步入队），Network 无 `api/event`；页面随即跳转，队列可能随卸载丢失。只能记为「已入队，后台无数据」。
- ai-town 侧：`window.plausible` 不是函数时 `trackPlausibleEvent` 返回 `false` 且**不入队**，NPC 回复不产生任何痕迹（D5）。
- 结论口径：未配置即未验证，不得计为上线或验收通过。

### 9.7 证据留档要求

每条证据须同时包含**交互半段**（操作 + 界面变化截图）与**事件半段**（请求体文本 / HAR / Console 队列长度截图），并记录环境（URL、`VITE_TOWN_URL`、`PLAUSIBLE_DOMAIN`、浏览器版本、时间戳）。不接受以静态阅读替代浏览器观测。

## 10. 与验收口径的对照

| 验收项 | 对应章节 | 状态 |
| --- | --- | --- |
| 记录 `use` 与 `fun:result` 的浏览器验证步骤与观测结果 | 第 9 节 | 步骤完整可执行；观测记录为空表，**本轮未取得运行时观测** |
| 评审结论覆盖未新增其他埋点 | 第 5 节 | 已完成（限于已读文件），附复跑命令 |
| 评审结论覆盖无价格内容 | 第 6 节 | 已完成（静态） |
| 评审结论覆盖原有交互未回退 | 第 7 节 | 已完成（静态清单核对） |
| 存在可复核的确定性评审记录 | 第 2–5 节源码摘录、第 8 节定位与 D 编号、第 9 节复现步骤 | 已完成 |

## 11. 文档性质声明

- 本文件是**评审记录**，不是上线证明，也不是验收通过通知。
- 本文件写成时：未执行构建、未执行 lint/单测、未打开浏览器、未访问分析后台、未做任何提交、预览或部署动作。
- 「通过（静态）」= 对快照 `1d1920fde87e161dc43fffca9a089bd82718aa25` 已读文件内容的确定性阅读结论；任何运行时事实以第 9 节实际执行结果与 CI 记录为准。
- 本文件不含价格、金额、套餐或优惠信息，也不含任何用户健康文本。
