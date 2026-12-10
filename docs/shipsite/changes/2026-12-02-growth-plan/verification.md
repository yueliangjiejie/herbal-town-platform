# 2026-12-02 增长策划 · 验收证据与回归审查

- 审查对象：首页 `/` 上的三项变更
  - `strat-2026-12-02-fbf21bec`（tool_ux）：补齐 `use`（用了工具）与 `fun:result`（拿到结果）漏斗事件
  - `strat-2026-12-02-d5a62ff6`（rework）：首页按工具页角色重写
  - `strat-2026-12-02-fb181e70`（title）：`/` 的 title 与 meta description
- 审查基准提交：`8203f0a55d447c79abcf45fb37912340c9750bcc`
- 本次只读文件：
  - `ai-town/src/components/HomeLanding.tsx`
  - `ai-town/src/App.tsx`
  - `ai-town/src/lib/funnelEvents.ts`
  - `ai-town/index.html`
  - `tests/e2e/test_e2e_journey.py`
  - `docs/business/analytics-baseline-2026-08-15.md`

## 0. 方法与边界（先读这一节）

本次审查**只做了静态源码阅读**。本次运行没有浏览器、没有 dev server、没有构建产物、没有测试执行结果，因此：

- 「真实浏览器中已观测到 X」这类句子本文一律不写。凡是要渲染、要运行、要跟旧版本比对才能确定的事项，统一标 `未验证`，并给出可执行的复核步骤。
- 状态图例：
  - `已核实（静态）`：源码里能直接读到证据，不需要运行。
  - `未验证`：需要运行 / 渲染 / 比对旧版本 / 访问生产环境才能确定。
  - `未满足`：静态阅读已足以判定基线要求当前没有达成。

### 结论汇总

| # | 验收项 | 结论 |
| --- | --- | --- |
| 1 | `use` + `fun:result` 在真实交互中可观测 | **部分未满足**：`use` 有真实交互调用点（静态已核实）；`fun:result` 在 `/` 的交互路径上没有调用点（未满足）；真实浏览器观测未执行（未验证） |
| 2 | 首页章节顺序 / 关键词 / 原有内容 / 无硬编码价格 | **基本满足（含未验证子项）**：章节顺序、五个关键词逐字覆盖、无价格字符串均为静态可核实；「真实截屏」素材为 `.svg` 且素材文件不在可读范围、旧版文案无法比对 → 未验证 |
| 3 | title 与 meta description 逐字一致 | **满足（静态逐字符比对）**；`/` 与 `/town/` 的对应关系未验证 |

## 1. `strat-2026-12-02-fbf21bec`：`use` 与 `fun:result`

### 1.1 上报通道实现（`ai-town/src/lib/funnelEvents.ts`）

| 事实 | 证据锚点 | 结论 |
| --- | --- | --- |
| 唯一出口，不新建第二套采集端点 | 文件头注释「上报通道复用 Analytics.tsx 注入的自托管 Plausible 脚本……不新建第二套采集端点或脚本」 | 已核实（静态） |
| 投递方式 | `deliver()` 中 `plausible(name, { props })`；`plausibleQueue()` 在脚本未就绪时创建 `window.plausible` 并把事件压入 `q` 队列 | 已核实（静态） |
| 本地可观测 | `notifyLocalObservers()` 在派发成功后 `window.dispatchEvent(new CustomEvent('town:funnel-event', { detail: { name, props } }))` | 已核实（静态） |
| props 内容 | `buildProps()` 只保留 `action`（非空）+ `sessionId`，另透传 `conversationId` / `messageId` / `playerId` / `cardId`；`action` 为空直接丢弃，不上报 | 已核实（静态） |
| `use` 去重 | `USE_FLAG = herbal-town-funnel-sent:use`，`trackUse()` 走 `send('use', USE_FLAG, …)`，同一会话只投递一次 | 已核实（静态） |
| `fun:result` 去重 | `resultFlag()` 按 `messageId → cardId → conversationId → action` 生成身份键，同一结果不重复投递 | 已核实（静态） |
| 测试钩子 | `setFunnelEventSink()` / `resetFunnelEventsForTests()`，仅用于单元测试 | 已核实（静态） |

### 1.2 `use`：调用点

`ai-town/src/components/HomeLanding.tsx` 中：

- `reportUse(action)` 以鸭子类型方式取 `funnelEvents.trackUse`，取不到就静默 return（`if (typeof track !== 'function') return;`），异常也被 `try/catch` 吞掉。
- `enterTown(source)` 先 `reportUse(\`enter-town:${source}\`)` 再 `onEnterTown()`。

实际触发点（同文件）：

| 交互 | 来源 | 是否上报 `use` |
| --- | --- | --- |
| 首屏「进入小镇」按钮 | `onClick={() => enterTown('hero')}` | 是（`action=enter-town:hero`） |
| 「实时小镇 · 与居民对话」按钮 | `onClick={() => enterTown('hero-realtime')}` | 是（`action=enter-town:hero-realtime`） |
| 收尾「进入小镇」按钮 | `onClick={() => enterTown('closing')}` | 是（`action=enter-town:closing`） |
| 「进入广西像素小镇（先选城市）」链接 | `onClick={() => reportUse('open-canvas-town')}` | 是（`action=open-canvas-town`） |
| 「使用帮助」按钮 | `onClick={onOpenHelp}` | 否 |
| 知识卡内「查看来源与审核方法」等普通链接 | 无 handler | 否 |

结论：`use` 有真实点击调用点，静态可核实。三点注意事项（如实记录，不算缺陷但会影响读数）：

1. 事件在**点击瞬间**投递，不是画布加载完成时；即「进入小镇」点了但资源加载失败，`use` 仍然计数。
2. `reportUse` 传入的 `surface: 'home-landing'` 会被 `buildProps()` 丢弃，实际 props 只有 `action` + `sessionId`。
3. 失败是静默的：`trackUse` 被重命名或未导出时，页面照常工作、漏斗静默归零，当前没有测试能发现。

### 1.3 `fun:result`：调用点（**未满足**）

- `funnelEvents.ts` 已实现并导出 `trackResult()`（注释：「拿到结果：结果真正可见时记录」）。
- 但在本次可读的 `HomeLanding.tsx` 与 `App.tsx` 中**没有任何 `trackResult` 调用点**：
  - `HomeLanding.tsx` 只引用了 `trackUse`（经 `reportUse` 包装）。
  - `App.tsx` 完全没有 import `funnelEvents`；其注释写「「用了工具」事件由 HomeLanding 通过 funnel-events 提供的接口上报，这里不另建通道」，只承诺了 `use`。
- 因此按现状在 `/` 上点进小镇、与居民对话、打开知识卡，都**不会**产生 `fun:result`，`town:funnel-event` 也不会派发 `fun:result`。
- 无法排除 `Game.tsx`、NPC 面板、知识卡组件等未纳入可读范围的文件里另有 `trackResult` 调用；但那不属于首页 `/` 的首屏交互路径，即使存在也不能让本条验收成立。

结论：`fun:result` 在 `/` 的交互路径上缺失 → **未满足**。修复方向（供实现任务参考，本文不改代码）：在知识卡可见 / NPC 回复可见的时刻调用 `trackResult({ action: '…', cardId | messageId })`。

### 1.4 真实浏览器观测方式（本次**未执行**）

本次没有浏览器，以下步骤只是给下一位复核者的可执行脚本，**不是观测结果**。

```js
// 1) 打开 /（或本地 dev server 的首页）
// 2) 挂本地观测：
window.addEventListener('town:funnel-event', (e) =>
  console.log('[funnel]', e.detail.name, e.detail.props));
// 3) 清掉会话去重，否则同一会话的第二次 use 不会投递：
sessionStorage.clear();
// 4) 点「进入小镇」
//    期望： [funnel] use {action:'enter-town:hero', sessionId:'…'}
//    期望（当前不会出现）：[funnel] fun:result {…}
// 5) 交叉核对队列（脚本未加载完成时事件先进队列）：
window.plausible && window.plausible.q && console.log(window.plausible.q.length);
```

同时可在 DevTools Network 中查看对自托管 Plausible（`plausible.shipsolo.io`）的 `/api/event` 请求体，确认 `n=use`、`n=fun:result` 与 props 一致。

去重要点：`use` 每会话一次，复核前必须 `sessionStorage.clear()` 或换无痕窗口，否则第二次点击看不到事件，容易误判为「没接上」。

测试证据现状：`tests/e2e/test_e2e_journey.py` 是 FastAPI `TestClient` 的接口旅程（登录、城市资产、任务进度、票据、安全边界），**不涉及浏览器，也不涉及漏斗事件**；可读范围内没有 Playwright/Cypress 之类的浏览器测试。所以「两条事件在真实浏览器交互中可被观测到」目前**没有自动化测试证据**。

## 2. `strat-2026-12-02-d5a62ff6`：首页按工具页角色重写

### 2.1 章节顺序（`ai-town/src/components/HomeLanding.tsx`）

| 序 | 期望章节 | 实现锚点 | 结论 |
| --- | --- | --- | --- |
| 1 | 首屏：一句话 + 「进入小镇」按钮，小镇画布最优先 | `header.town-hero.home-hero`；`p.home-hero-oneliner`（一句话）；`button.home-hero-enter`「进入小镇」；`figure.home-hero-canvas` 预览图 + 文案「小镇画布最优先」；点击后 `App.tsx` 切到 `section#town-canvas-shell` 渲染实时画布 | 已核实（静态，顺序）；「画布最优先」的视觉层级未渲染 → 未验证 |
| 2 | 小镇里能做什么（漫游 / 与居民对话 / 打开知识卡） | `section.home-section` + `#home-abilities`，三个 `article.home-ability`：① 漫游 ② 与居民对话 ③ 打开知识卡 | 已核实（静态）；三张插图是 `.svg`，brief 要求「用真实截屏」→ 未验证（见 2.4） |
| 3 | 三步上手（进入 → 选择节气 → 打开知识卡） | `ol.home-steps` 三项，`<strong>` 依次为 进入 / 选择节气 / 打开知识卡，导语「不用注册也能开始：进入 → 选择节气 → 打开知识卡。」 | 已核实（静态） |
| 4 | 一张真实知识卡（内容、来源与审核版本） | `article.home-knowledge-card`，`dl.home-card-fields` 含 来源 / 引用 / 版本（内容版本 v1 · 审核版本 1）/ 审核状态 / 安全提示 | 已核实（静态） |
| 5 | 免责与安全边界（压缩后移到说明之后） | `section.home-section.home-safety` + `#home-safety`，六条边界（不诊断 / 不开方不给剂量 / 不宣称疗效不卖药 / 不收集健康信息问诊 / 药膳内容非食疗处方 / 急症拨 120），并链到 `safety/` 完整七条 | 已核实（静态）：位于第 2–4 节说明之后、FAQ 之前 |
| 6 | 常见问题（注册 / 内容依据 / 手机能不能用） | `div.home-faq` 三个 `details`：要不要注册？ / 内容依据是什么？ / 手机能不能用？ | 已核实（静态） |
| 7 | 收尾回到「进入小镇」 | `section.home-closing` + `onClick={() => enterTown('closing')}` | 已核实（静态） |

章节顺序与 brief 一致：首屏 → 能做什么 → 三步上手 → 真实知识卡 → 安全边界 → FAQ → 收尾。

### 2.2 关键词覆盖（要求逐字自然出现）

| 关键词 | 出现位置 | 结论 |
| --- | --- | --- |
| 健康小镇 | `ul.home-keywords` 第一项；首屏一句话「健康小镇「药膳小镇」是一座可漫游的像素小镇……」 | 已核实（静态） |
| 药膳小镇 | `ul.home-keywords` 第二项；首屏一句话；`p.town-hero-summary`「「药膳小镇」——百草、节气、药膳与经方学习的互动小镇。」；`h1` 上方 kicker 附近的正文 | 已核实（静态） |
| 本草纲目 药膳 | `ul.home-keywords` 第三项；知识卡小节导语「小镇里的本草纲目 药膳 内容长这样」 | 已核实（静态） |
| 节气 药膳 | `ul.home-keywords` 第四项；三步上手第 2 步「比如立秋的节气 药膳 餐桌记录」 | 已核实（静态） |
| 像素小镇 中医 | `ul.home-keywords` 第五项；能做什么导语「一座像素小镇 中医 的三件事」 | 已核实（静态） |

五个关键词都能在正文（不只是关键词列表）中自然出现，没有查重式的硬堆。

### 2.3 原有内容保留

页面级（`ai-town/src/App.tsx`，静态已核实均仍在）：

- 使用帮助弹窗全文（五个小节 + 安全提示），`contentLabel="药膳小镇使用帮助"`。
- `TownAtlasPanel`（总览五处学习地标 / 经方医馆入口）与 `handleClinicEntry` 一次性票据逻辑。
- `SeasonalChallengePanel`（季节挑战）。
- `DeferredPanel`「城市定制与像素名片」（`CityCustomizationPanel`）与「家乡药膳记忆」（`FoodMemoryPanel`），仍是展开后再懒加载。
- 页脚整组：`MusicButton`、GitHub、经方医馆、`InteractButton`、帮助、品牌说明链接、品牌名「药膳小镇」。
- `ToastContainer`、`AnalyticsScripts`、`ReactModal` 与 `modalStyles`。
- 进入 / 退出小镇的画布切换逻辑（`#town-canvas-shell` + `scrollIntoView`）与 `canvasTownUrl`。

`HomeLanding.tsx` 自身的「原有文案是否全部保留」→ **未验证**：本次快照只有改版后的版本，没有变更前的 `HomeLanding.tsx` 可比对，无法证明没有删掉旧段落。复核方式：对该文件做 `git diff 8203f0a^..8203f0a -- ai-town/src/components/HomeLanding.tsx` 逐段核对。

### 2.4 「真实截屏」素材（未验证）

三处能力插图引用的是 `assets/home/walk-town.svg`、`assets/home/talk-resident.svg`、`assets/home/open-knowledge-card.svg`，首屏预览为 `assets/home/town-canvas-preview.svg`。brief 要求「用真实截屏」，而 `.svg` 不是截屏格式——可能是截图转描、也可能是示意插画。素材文件本身不在本次可读范围内，`alt` 文案（如「在南宁像素地图上漫游的实时画面」）也不能作为真实性证据。→ **未验证**，需人工打开素材与线上画布比对。

### 2.5 无硬编码价格

在 `HomeLanding.tsx`、`App.tsx` 两个可读文件中检索 `¥`、`价格`、`套餐`、`订阅`、`付费`、`收费`：**均无命中**。`元` 的唯一命中来自帮助弹窗里的「完成研习地图上的学习单元后……」的「学习单元」，不是货币金额。

结论：`/` 上**未发现硬编码价格**（可读范围内）。附带两点如实说明：

1. 页面当前**没有任何付费模块或价格区块**，「拿到结果之后才提示付费」这一步在 `/` 上并不存在；因此 brief 的「页面若有价格必须从站点 plan contract 渲染」目前是空满足（无价格可渲染）。
2. 支付目录 / plan contract 本身不在本次可读范围内，无法核实其存在、价格口径与渲染接口。

### 2.6 转化路径顺序

| 步骤 | 实现 | 结论 |
| --- | --- | --- |
| 落地即工具 | 首屏直接给「进入小镇」按钮，点击即切画布（`enterTown`），无注册墙 | 已核实（静态） |
| 使用工具 | 画布 / 实时小镇 / 居民对话入口 | 已核实（静态） |
| 拿到结果 | 知识卡（内容 + 来源 + 审核版本）、居民回复 | 内容已核实（静态）；但**无 `fun:result` 上报**，见 1.3 |
| 付费提示 | 页面上不存在任何付费提示 | 已核实（静态）：顺序上确实没有把付费前置 |

## 3. `strat-2026-12-02-fb181e70`：title 与 meta description 逐字比对

比对文件：`ai-town/index.html`。

| 字段 | 期望（brief 原文） | 实际（`ai-town/index.html`） | 结论 |
| --- | --- | --- | --- |
| `<title>` | 健康小镇｜学本草、节气与药膳（本草纲目数智中医） | 健康小镇｜学本草、节气与药膳（本草纲目数智中医） | 逐字符相同 |
| `meta[name=description]` | 走进可漫游的像素小镇，按节气认识本草、药材与药膳；知识卡标注来源与审核版本，仅用于中医文化学习，不替代执业医师诊断。 | 走进可漫游的像素小镇，按节气认识本草、药材与药膳；知识卡标注来源与审核版本，仅用于中医文化学习，不替代执业医师诊断。 | 逐字符相同 |

逐字比对要点（易错处都一致）：

- 分隔符是全角竖线 `｜`（U+FF5C），不是半角 `|`。
- 括号是全角 `（）`，不是半角 `()`。
- 顿号 `、` 用于「学本草、节气与药膳」。
- description 的标点是「，…，…；…，…。」全角，结尾有句号。

额外一致性（非验收项，顺带记录）：`og:title`、`og:description` 与上面两条字符串完全相同；`og:site_name` 为「本草纲目数智中医 HealGardens」。

未验证项：该文档的 `canonical` 与 `og:url` 都声明 `https://healgardens.com/town/`，仓库内也没有另一份根域 `/` 的 `index.html`。生产环境根 `/` 是否就返回这份文档，本次无法核实（无构建产物、无部署访问）。若根 `/` 由别的应用提供，本条需在真实入口再复核一次。

## 4. 未覆盖 / 未满足项汇总

| 编号 | 事项 | 状态 | 复核方式 |
| --- | --- | --- | --- |
| U1 | `fun:result` 在 `/` 交互路径上无调用点 | **未满足**（静态可判） | 补调用点后按 1.4 观测 |
| U2 | 真实浏览器中 `use` / `fun:result` 的实观测 | 未验证（本次无浏览器） | 按 1.4 执行并留 DevTools 截图 / 请求体 |
| U3 | 首页三张能力图 + 首屏预览是否为「真实截屏」 | 未验证（素材为 `.svg`，文件不在可读范围） | 打开素材与线上画布人工比对 |
| U4 | `HomeLanding.tsx` 旧版文案是否全部保留 | 未验证（无变更前版本可比对） | `git diff` 改版前后 |
| U5 | 首屏「小镇画布最优先」的视觉层级（DOM 顺序是文案在前、预览图在后） | 未验证（需渲染） | 真机首屏截图，核对首屏可见区域 |
| U6 | 根域 `/` 与 `canonical /town/` 的对应关系 | 未验证（无部署产物） | 访问生产 `/` 查看返回的 HTML `<title>` |
| U7 | 支付目录 / plan contract 的价格口径与渲染接口 | 未核实（不在可读范围）；页面本身无价格，故无违规 | 需实现任务提供 plan contract 证据 |
| U8 | 漏斗事件的自动化测试覆盖 | 无（`tests/e2e` 仅接口旅程，不含浏览器与漏斗） | 需新增浏览器测试 |
| U9 | 漏斗失败静默：`trackUse` 走鸭子类型 + `try/catch`，重命名会静默归零 | 风险记录（非本轮验收项） | 建议加最小单测或直接 import 强类型引用 |

## 5. 复现清单（命令级，本次运行**未执行**）

```bash
# 1) 漏斗调用点：期望看到 trackUse 命中，trackResult 无命中
grep -n "trackUse\|trackResult" ai-town/src/components/HomeLanding.tsx ai-town/src/App.tsx

# 2) title / description 逐字比对
grep -n -A3 "<title>" ai-town/index.html
grep -n -A3 'name="description"' ai-town/index.html

# 3) 关键词覆盖
grep -n "健康小镇\|药膳小镇\|本草纲目 药膳\|节气 药膳\|像素小镇 中医" ai-town/src/components/HomeLanding.tsx

# 4) 硬编码价格（元 的命中会是「学习单元」，需人工排除）
grep -nE "¥|价格|套餐|订阅|付费|收费|元" ai-town/src/components/HomeLanding.tsx ai-town/src/App.tsx
```

构建与测试由 runtime / CI 执行（`ci.yml` 的全量构建与测试），本文不自报任何构建、测试、预览或部署结果。

## 6. 一句话结论

title 与 meta description 已逐字落地；首页章节顺序、关键词覆盖、无硬编码价格均静态成立；但漏斗只接上了 `use`，**`fun:result` 在 `/` 上没有任何调用点**，因此「拿到结果的时刻记录 fun:result」这条验收当前未达成，且两条事件在真实浏览器中的观测尚未有人执行过——上表 U1–U9 是可复核的未覆盖清单。
