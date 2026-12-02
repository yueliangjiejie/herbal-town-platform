# 增长事件契约：use / fun:result（2026-12-03 增长策划）

- 对应策划记录：`strat-2026-12-03-fbf21bec`（tool_ux）
- 涉及页面：站点根路径 `/`
- 基准提交：`333285f71a96b5b879704b4dc0121a79b8de547b`
- 文档性质：**实现契约**。本文件只定义「后续实现任务应当怎么做」，不声明任何已上线、已预览、已部署或已验收的事实。
- 事件范围：**只新增 `use` 与 `fun:result` 两条事件**，不新增其他任何埋点。

## 0. 结论速览

| 项 | 结论 |
| --- | --- |
| `/` 对应视图 | `clinic/frontend/src/router/index.ts` 中 `{ path: '/', component: Landing }` → `clinic/frontend/src/views/Landing.vue` |
| 「进入小镇」真实交互 | `Landing.vue` 顶部导航按钮「← 药膳小镇」，`@click="backToTown"` |
| 导航目标 | `window.location.href = `${townUrl}/``，`townUrl = VITE_TOWN_URL || '/town'` → 默认 `/town/` |
| 上报通道 | 自托管 Plausible 自定义事件（`window.plausible(name, { props })`） |
| 不可用通道 | Cloudflare Web Analytics 只承载页面浏览/性能，不能承载自定义事件 |
| `use` 触发点 | `Landing.vue` `backToTown()`，跳转赋值之前 |
| `fun:result` 触发点 1 | `Knowledge.vue` 知识卡列表项点击（抽成 `openCard()`） |
| `fun:result` 触发点 2 | `Consultation.vue` `send()` 内 assistant 消息 push 之后 |

## 1. `/` 的落点与「进入小镇」的真实交互

### 1.1 路由事实（clinic/frontend/src/router/index.ts）

- `{ path: '/', component: Landing, meta: { public: true } }`
- `{ path: '/town', component: TownPortal, meta: { public: true } }`
- `{ path: '/clinic', component: ClinicEntry }`、`clinicEntryPath`（按 `BASE_URL` 切换 `/entry` 或 `/clinic/entry`）同为 `ClinicEntry`
- 兜底：`{ path: '/:pathMatch(.*)*', redirect: '/' }`
- **没有 `/canvas-town` 路由**。`/canvas-town/` 由 ai-town 应用自身提供（README 目录结构：`ai-town/public/canvas-town/`），不经过 clinic 路由表。

### 1.2 进入小镇的完整链路

1. `/` → `clinic/frontend/src/views/Landing.vue`
   - 元素：`.landing-nav-actions` 内第一个按钮 `<el-button text @click="backToTown">← 药膳小镇</el-button>`
   - 函数：`<script setup lang="ts">` 中的 `function backToTown()`
   - 当前实现：`window.location.href = `${townUrl}/``
   - `const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')` → 默认拼出 `/town/`
2. `/town` → `clinic/frontend/src/views/TownPortal.vue`
   - 按钮「进入小镇」与「定制我的家乡」都调用 `openTown()`：`window.location.href = `${townUrl}/``，此处 `townUrl = VITE_TOWN_URL || 'http://127.0.0.1:5173'`
   - 按钮「前往经方医馆」调用 `openClinic()`：`window.location.href = '/clinic'`
3. 小镇内部 `/canvas-town/` 由 ai-town 渲染器提供，页面为站点级静态/前端路由，不在 clinic 路由表内。

### 1.3 契约决定：`use` 只接在 `/` 的 `backToTown()` 上

- 策划要求在 `/` 上把「进入小镇」接到真实交互，因此**唯一**接线点是 `Landing.vue` 的 `backToTown()`。
- **`/town` 的 `openTown()`（按钮文案恰为「进入小镇」）本轮不接线**：它与 `backToTown()` 属同一段连续导航，两处都记会让一次「进入小镇」产生两条 `use`，直接污染漏斗分母。此排除为有意决定，不是遗漏。
- `openClinic()`（前往经方医馆）不属于「进入小镇」，不埋点。
- `window.location.href` 赋值后页面即卸载，因此上报**必须在赋值之前同步完成**（走队列，不等待网络）。
- 环境注意：`Landing.vue` 默认目标 `/town`、`TownPortal.vue` 默认目标 `http://127.0.0.1:5173`，两者默认值不一致；部署必须显式配置 `VITE_TOWN_URL`。`use` 只记录点击动作，不依赖跳转是否成功。

## 2. 仓库既有埋点链路

| 通道 | 位置 | 加载方式 | 能否承载自定义事件 |
| --- | --- | --- | --- |
| 自托管 Plausible（`plausible.shipsolo.io`） | `clinic/frontend/scripts/inject-analytics.mjs`（构建后改写 `dist/index.html`）；`ai-town/src/components/Analytics.tsx`（运行时兜底） | `<script defer data-domain="$PLAUSIBLE_DOMAIN" src="$PLAUSIBLE_SRC">`，`PLAUSIBLE_SRC` 默认 `https://plausible.shipsolo.io/js/script.js` | **能**：`window.plausible(name, { props })` |
| Cloudflare Web Analytics | 构建时注入 `CF_WEB_ANALYTICS_TOKEN` beacon；`docs/business/cloudflare-web-analytics-setup.md` 记录后台已启用自动注入 | `beacon.min.js` | **不能**：只有页面浏览与性能指标 |
| 分析基线口径 | `docs/business/analytics-baseline-2026-08-15.md`、`docs/business/cloudflare-web-analytics-setup.md` | 后台读数 | 文档明确：「不用页面浏览代替转化」；「如后续增加自定义事件，先通过数据最小化和隐私审查」 |

### 2.1 注入逻辑的既有约束（改动时不得破坏）

- `inject-analytics.mjs` 的幂等判断是字符串包含：Plausible 看 `html.includes('plausible')`，Cloudflare 看 `html.includes('cloudflareinsights')`；两者都不存在时才注入，且注入锚点是 `</head>`。
- `Analytics.tsx` 用 `document.querySelector(`script[data-domain="${PLAUSIBLE_DOMAIN}"]`)` 查重，目的是「不重复加载、不重复计数」。任何新增的加载/兜底逻辑必须复用同一 guard。
- 未配置 `PLAUSIBLE_DOMAIN` 时，页面不会有 Plausible 脚本，`window.plausible` 不存在；此时事件只能进队列，后台看不到数据。这属于**未配置即无数据**，实现任务必须显式降级（不抛错、不影响页面交互），验收记录也只能如实写「未配置」，不得记为已上线。

### 2.2 漏斗现状（来自策划 brief，本文档未复核后台）

- 平台口径来访 9 次；`use` 记录 0、`fun:result` 记录 0 —— 即漏斗中段与末段完全缺数。本契约的目标就是让「来访 → 用了工具 → 拿到结果」三段可比。

## 3. 事件契约

| 事件名 | 触发时机 | 触发次数 | 必需字段 |
| --- | --- | --- | --- |
| `use` | `/` 页 `Landing.vue` 点击「← 药膳小镇」，在 `backToTown()` 内、`window.location.href` 赋值之前 | 每次点击 1 次 | `surface: 'landing'`、`target: 'town'` |
| `fun:result` | ① 打开一张已审核知识卡（`Knowledge.vue` 列表项点击并渲染详情）② 一次对话回复完成并展示（`Consultation.vue` `send()` 中 assistant 消息 push 之后） | 每拿到一次结果 1 次 | `surface ∈ {'knowledge','consultation'}`、`target ∈ {'knowledge_card','consultation_reply'}` |

共同约束：

1. 事件名只有 `use` 与 `fun:result` 两个，**不新增第三个事件名**。
2. 字段值只能是上表固定枚举字符串，不透传任何自由文本、id 或标题。
3. 同一次交互不得重复计数（例如同一 `click` 事件只调一次；键盘触发与点击触发不叠加）。
4. 结果未产生（请求失败、无 assistant 消息、未渲染详情）时不触发 `fun:result`。

## 4. 上报函数签名

下游任务创建的文件：`clinic/frontend/src/utils/analytics.ts`

```ts
export type GrowthEventName = 'use' | 'fun:result'
export type GrowthSurface = 'landing' | 'knowledge' | 'consultation'
export type GrowthTarget = 'town' | 'knowledge_card' | 'consultation_reply'

export interface GrowthEventProps {
  surface: GrowthSurface
  target: GrowthTarget
}

export function trackGrowthEvent(name: GrowthEventName, props: GrowthEventProps): void
```

行为要求：

1. 同步、无返回值、不抛错、不阻塞交互；无 `window`（SSR/构建期）时直接 return。
2. `window.plausible` 已是函数 → 直接 `plausible(name, { props })`。
3. 脚本尚未加载（defer 中或未配置）→ 落入 Plausible 官方队列形态：`window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments) }`，脚本加载后自动冲刷。
4. **不自建 `<script>` 注入**：加载仍由 `inject-analytics.mjs`（生产构建）与 `Analytics.tsx`（ai-town）负责。若后续确需前端兜底加载，必须复用 `script[data-domain=...]` 查重。
5. props 类型收敛为上面三个联合类型，从类型层面禁止传入文本或 id。

调用形态：

```ts
// Landing.vue
trackGrowthEvent('use', { surface: 'landing', target: 'town' })

// Knowledge.vue
trackGrowthEvent('fun:result', { surface: 'knowledge', target: 'knowledge_card' })

// Consultation.vue
trackGrowthEvent('fun:result', { surface: 'consultation', target: 'consultation_reply' })
```

`views/*.vue` 内的 import 路径为 `import { trackGrowthEvent } from '../utils/analytics'`。

## 5. 触发点的确切文件与函数

### 5.1 `use` —— 进入小镇

- 文件：`clinic/frontend/src/views/Landing.vue`
- 函数：`<script setup lang="ts">` 中的 `function backToTown()`（当前只有一行 `window.location.href = `${townUrl}/``）
- 绑定元素：模板 `.landing-nav-actions` 内 `<el-button text @click="backToTown">← 药膳小镇</el-button>`
- 接线要求：在 `window.location.href = ...` **之前**调用 `trackGrowthEvent('use', { surface: 'landing', target: 'town' })`，保证卸载前同步入队。
- 不得改动：`landing-hero`、`feature-grid`、`landing-boundary`、登录/注册按钮、`backToTown()` 的跳转目标语义。

### 5.2 `fun:result`（一）—— 打开一张已审核知识卡

- 文件：`clinic/frontend/src/views/Knowledge.vue`
- 现状：知识列表 `<article v-for="item in items" @click="selected=item;pathResult=null" :class="{selected:selected?.id===item.id}">`
- 要求：把内联表达式抽成具名函数，并只在成功打开时上报一次：

```ts
function openCard(item: any) {
  selected.value = item
  pathResult.value = null
  trackGrowthEvent('fun:result', { surface: 'knowledge', target: 'knowledge_card' })
}
```

模板改为 `@click="openCard(item)"`；`showGraph()`、`findPath()`、检索框不埋点。

- 「已审核」的判定：当前 `Knowledge.vue` 通过 `request.get('/knowledge', { params: { page: 1, page_size: 100, keyword, item_type } })` 取数，条目字段是 `id / item_type / title / summary / content / source / version`，**前端没有可见的审核状态过滤**。因此契约要求：审核状态由 `/knowledge` 接口在服务端保证（只返回已审核/已发布条目）；若条目上确有审核字段（如 `review_status`、`status`），实现必须在非通过状态下不触发。若实现时确认接口未做过滤，应停下来回报为待确认项，不得用前端猜测替代。

### 5.3 `fun:result`（二）—— 一次对话回复展示

- 文件：`clinic/frontend/src/views/Consultation.vue`
- 函数：`async function send()`
- 位置：在 assistant 消息入列之后、`finally` 之前，即
  `messages.value.push({sender:'assistant',content:response.data.next_question})` 之后调用
  `trackGrowthEvent('fun:result', { surface: 'consultation', target: 'consultation_reply' })`
- 明确不埋：`start()`（开场提问，不是「拿到结果」）、`complete()`（生成辨证草稿，属另一条结果链路，本轮不在范围内）、`load()`（历史加载）。
- 请求失败、无 assistant 消息时不触发。
- 不上报 `messages`、`answer`、`complaint`、`report` 或任何对话文本，只传固定枚举。

## 6. 字段与隐私边界

允许上报：事件名、`surface`、`target`（固定枚举）。Plausible 自动附带的页面 URL 与来源属既有口径，不新增。

禁止上报：

- 任何主诉、症状、舌脉、体质、问诊或辨证文本；NPC 对话内容；知识卡标题与正文；
- 用户标识（id、手机号、邮箱、token）；
- 价格、金额、套餐、优惠、支付相关信息；
- 任何自由文本字段或来源页 raw query。

与 `docs/business/cloudflare-web-analytics-setup.md` 的既有口径一致：统计只到页面/交互级，不上报健康文本；新增自定义事件须满足数据最小化。

## 7. 可观测与验收方法（不构成本文档的上线声明）

1. 无痕窗口访问 `/`，Network 面板过滤 `plausible` / `event`：`script.js` 成功加载后，点击「← 药膳小镇」应出现一次发往 `https://plausible.shipsolo.io/api/event` 的 POST，请求体中可见事件名 `use` 与 props `{"surface":"landing","target":"town"}`（URL 编码）。
2. 登录后在 `/knowledge` 点开一条知识卡、在 `/consultation` 发送一条消息并收到回复，各应产生一次 `fun:result`，且 props 分别为 `knowledge_card` 与 `consultation_reply`。
3. `PLAUSIBLE_DOMAIN` 未配置时：控制台 `window.plausible.q` 可见累积事件，Network 无请求 —— 记为「未配置，无数据」。
4. 事件名唯一性检查：`grep -R "trackGrowthEvent(" clinic/frontend/src` 只应出现在 `Landing.vue`、`Knowledge.vue`、`Consultation.vue` 三处，事件名集合恰为 `{use, fun:result}`。
5. Cloudflare 后台只能验证页面浏览，不能用于验证自定义事件；不要用它的读数替代本契约的验收。

## 8. 下游任务引用清单

| 任务 | 改动内容 | 目标路径 |
| --- | --- | --- |
| A（埋点模块） | 新建 `trackGrowthEvent`，含队列降级 | `clinic/frontend/src/utils/analytics.ts`（新建） |
| B（use 接线） | `backToTown()` 内跳转前上报 | `clinic/frontend/src/views/Landing.vue` |
| C（fun:result 接线） | 新增 `openCard()`；`send()` 内 assistant 消息后上报 | `clinic/frontend/src/views/Knowledge.vue`、`clinic/frontend/src/views/Consultation.vue` |

依赖顺序：A 先于 B、C；B 与 C 修改的文件互不重叠，可并行。三个任务都不得改动首页既有内容与交互，也不得在代码或注释里写入价格文案。

## 9. 未决与风险（实现前需确认）

1. `/knowledge` 是否只返回已审核条目（见 5.2）。未确认前，`fun:result` 的「已审核知识卡」前提不成立。
2. 生产构建是否配置 `PLAUSIBLE_DOMAIN`；未配置则事件只进队列、后台无记录。
3. 部署环境的 `VITE_TOWN_URL` 取值（`Landing.vue` 默认 `/town`，`TownPortal.vue` 默认 `http://127.0.0.1:5173`）。`use` 只记点击，但漏斗下游依赖该配置正确。
4. 小镇 NPC 对话组件（`ai-town/`）不在本次读取范围内。若产品口径中的「一次对话回复」指小镇 NPC 回复而非医馆问诊回复，需另开任务并扩展读取范围；本契约按医馆问诊 `Consultation.vue send()` 定义。
5. brief 中的「来访 9 次、use 0、fun:result 0」来自策划，本文档未复核分析后台。
