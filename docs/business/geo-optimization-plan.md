# GEO 优化执行方案（本草纲目数智中医 / HealGardens）

> 配套诊断：`diag-output/GEO诊断报告-本草纲目药膳小镇.html`（AIVO **43/100，较差**）
> 数据基线：`diag-output/本草纲目药膳小镇中医药膳文化数字小镇-diag-report.json`（可复跑对比）
> 本方案自 2026-09-28 起执行；执行主体：运营 + 开发 + 老中医审核

---

## 一、结论先行：43 分是"语料缺席"，不是产品力不足

| 维度 | 现状 | 目标 | 根因诊断 |
|---|---:|---:|---|
| AI 搜索可见度 | 24 | 49 | 8 平台 × 15 问题，综合提及率 **10%（12/120）**，全部是长尾附带提及，**零次进入推荐主答案** |
| 基建完善度 | 45 | 70 | 官网可用（62）、知识卡页存在；但**自媒体仅 1 条（GitHub）、权威媒体 0 条**，且主名三套并存 |
| 竞品位势 | 30 | 55 | 大家中医 / 成杰经方 / 中医通已占位；「药膳小镇」词被实体文旅小镇占据 |
| 舆情健康度 | 74 | 82 | **四维最高分**。安全边界设计有效绕开了品类负面，无需大改 |

**核心判断**：不是产品不好，是 **AI 语料库里几乎不存在这个实体**。这类分最好修——因为修的是"被找到"，不是"被喜欢"。

---

## 二、总策略：三步走，按"影响 × 成本"排序

```
P0 实体确权  →  P1 内容供给  →  P2 站外权威
（让 AI 认识你）  （让 AI 有话说）  （让 AI 敢引用你）
  成本低·见效快      中成本·决定提及率    高成本·决定位势
```

诊断给出的 5 条优先行动，映射到本轮执行：

| # | 诊断优先行动 | 本轮状态 |
|---|---|---|
| 1 | 收敛品牌实体为单一主名 + 建 entity home 页 | ✅ **代码层已完成，待部署** |
| 2 | 部署收录基础，提交 GSC / Bing | ⏳ **需你在自己终端执行**（沙箱无部署凭证） |
| 3 | 知识卡扩成 30–50 篇可被 AI 引用的问答页 | ⏳ 内容阶段（见第四节） |
| 4 | 借广西政务/党报来源产出「广西药膳文化地图」系列页 | ⏳ 内容阶段 |
| 5 | 建立防混同与品类对冲内容 | ✅ 已建实体页归并声明；其余待补 |

---

## 三、P0：实体与基建（本轮已交付代码，待部署）

### 3.1 已完成的修复

| 项目 | 文件 | 说明 |
|---|---|---|
| **品牌实体主页**（最高杠杆） | `ai-town/public/entity/index.html` + `index.md` | 单一主名「本草纲目数智中医（HealGardens）」+ 别名映射 + 产品模块从属关系 + **同名主体归并声明**；带 Organization/WebSite/WebPage JSON-LD |
| **首页结构化数据升级** | `ai-town/index.html` | 单一 `WebApplication` → **`@graph`**（Organization + WebSite + WebApplication 互链），补 `disambiguatingDescription`、`sameAs`、`publisher` |
| **sitemap 补全** | `ai-town/scripts/generate-city-pages.mjs` | 原生成器**漏了 about / awards**；现纳入 entity(0.9)、method/safety/compare(0.7)、about(0.6)、awards(0.5) |
| **旧别名清理** | `ai-town/scripts/generate-city-pages.mjs` | 修复 **19 处**仍把站点名写成「本草药膳小镇」的地方（含 `og:site_name`、`isPartOf`、`<title>`）——这是持续稀释主名的隐性泄漏 |
| **3 个内容页（P1）** | `public/knowledge/method/`、`public/compare/`、`public/safety/`（各含 `.md`） | 对冲诊断 Q4 / Q7 / Q8；知识卡库已加入口 |
| **robots 放行 AI 爬虫** | `ai-town/public/robots.txt` | 显式放行 GPTBot / OAI-SearchBot / ClaudeBot / PerplexityBot / Bytespider / Google-Extended / 豆包 / Kimi 等 16 个 UA，并保留 `/clinic/ /api/ /uploads/` 屏蔽 |
| **AI 摘要增补** | `ai-town/public/llms.txt` | 加实体页、归并声明、英文卡入口、已发布 Agent Skills、代码仓库 |
| **内链** | `about/index.html`、`awards/index.html`、`src/App.tsx` 页脚 | 首页页脚加「品牌说明」入口；about/awards 互链实体页 |

> ✅ 已通过 `tsc --noEmit`（0 错误）、JSON-LD 全部 `JSON.parse` 合法、`generate-city-pages.mjs` 语法检查通过。

### 3.2 待部署清单（需你在自己终端执行）

> ⚠️ **当前线上仍是旧构建**：`https://healgardens.com/town/` 的 title/H1 仍是「本草药膳小镇」、`og:site_name` 仍是 `Heal Gardens`——修复代码在仓库里但**没上线**。这是目前最贵的一处浪费：改了等于没改。

```bash
# 1) 生产构建（沙箱跑不了 vite build，必须本机终端）
cd "/Users/yguyg/Codex实操案例 20260713/本草纲目药膳小镇"
VITE_CONVEX_URL="<你的 Convex 地址>" bash deployment/build-production.sh

# 2) 部署（按你现有 VPS + Caddy 流程；目标是让 ai-town/dist 同步到 /srv/herbal-town-platform/ai-town/dist）
#    并让 .cloudflare/dist/town/ 同步（若同时用 Cloudflare）

# 3) 上线后逐项验收
curl -s https://healgardens.com/town/ | grep -o '<title>[^<]*</title>'          # 应为「本草纲目数智中医 · 药膳小镇…」
curl -s https://healgardens.com/town/entity/ -o /dev/null -w '%{http_code}\n'   # 应为 200
for p in /town/knowledge/method/ /town/compare/ /town/safety/; do echo "$(curl -s -o /dev/null -w '%{http_code}' https://healgardens.com$p)  $p"; done   # 应全为 200
curl -s https://healgardens.com/sitemap.xml | grep -cE '/town/(entity|compare|safety)/|/town/knowledge/method/'   # 应 ≥4
curl -s https://healgardens.com/robots.txt | grep -c 'GPTBot'                    # 应 ≥1
curl -s https://healgardens.com/town/knowledge/ | grep -o 'og:site_name" content="[^"]*"'   # 应为「本草纲目数智中医」
```

### 3.3 收录提交（卡片 2 的关键动作）

- [ ] Google Search Console：验证 `healgardens.com` 所有权 → 提交 `sitemap.xml`
- [ ] Bing Webmaster Tools：同上（Bing 数据被 ChatGPT / Copilot 检索链路使用）
- [ ] 百度搜索资源平台：提交 sitemap（中国大陆主战场，AI 引用权重高）
- [ ] 微信/字节站内搜索入口登记（如后续有公众号/头条号）

---

## 四、P1：内容供给（真正决定提及率）

### 4.1 逻辑

诊断的 15 个问题里，**你一次都没进入推荐主答案**。原因是 AI 找不到"可直接摘录的答案单元"。要让 AI 引用你，就得生产**结构清晰、有出处、可独立成立**的页面。

### 4.2 内容矩阵（对准诊断里的真实提问）

| 问题簇（诊断原文） | 目标用户群 | 目标落地页 | 主关键词 | 证据门槛 |
|---|---|---|---|---|
| Q1 中药膳文化，有没有能边玩边学的产品推荐 | 25-35 轻学习用户 | `/town/` + `/town/knowledge/` | 药膳文化 / 边玩边学 | 已审核知识卡 |
| Q2 像素小镇·中医药主题游戏，有哪些推荐 | 25-35 轻学习用户 | `/town/canvas-town/` | 像素小镇 / 中医药主题游戏 | 玩法说明 + 截图 |
| Q3 药材性味归经学习卡，哪里找 | 经方爱好者 / 中医学生 | `/town/knowledge/{herb}/` | 性味归经学习卡 | 来源 + 版本 + 审核状态 |
| Q4 中医知识，怎么判断来源可不可信 | 经方爱好者 | ✅ 已建 `/town/knowledge/method/` | 中医知识来源可信度 | 方法论页（可引用 AGENTS.md 契约） |
| Q5 药膳小镇·广西，哪里可以体验 | 泛文化用户 / 游客 | `/town/city/{city}/` | 广西药膳 / 药膳小镇体验 | **政府 / 文旅 / 党报来源** |
| Q6（品牌词）本草纲目数智中医是什么 / 靠谱吗 | 全量 | `/town/entity/` ✅ 已建 | 本草纲目数智中医 | 实体页 + 获奖 |
| Q7（对比词）大家中医 / 问止中医 / 本草纲目数智中医 对比 | 经方爱好者 | ✅ 已建 `/town/compare/` | 中医学习工具怎么选 | 按形态维度对比，不做品牌排名 |
| Q8（品类风险词）药膳是不是智商税 / 养生课割韭菜 | 泛文化用户 | ✅ 已建 `/town/safety/` 安全边界公开承诺 | 药膳 智商税 / 功效宣称 | 不作疗效承诺的书面承诺 |

**已建 3 个页面**（2026-09-28）：`/town/knowledge/method/`（来源可信度方法论）、`/town/compare/`（工具选型指南）、`/town/safety/`（安全边界公开承诺）。这三页直接对冲 Q4、Q7、Q8——诊断里最容易丢分的三类问法。三者均已同步 `.md` 孪生版、已纳入 sitemap，并从知识卡库加入口。

> 对比页的取舍：**没有**点名具体工具做优劣评比（一是拿不出经过核验的第三方事实，二是避免贬损风险），改为「按产品形态的四类维度对比 + 诚实说明我们不适合谁」，仅在「搜索时你会遇到的名字」一节作中性类别归属说明。

### 4.3 内容红线（遵循 `AGENTS.md`，不可破）

- 每张公开卡必须带 `source_ids` / `source_titles` / `knowledge_versions` / `safety_notice` / `status`
- 仅 `status=2` 的卡进入公开检索与 NPC 上下文；未审核内容不进公共 API
- 不输出诊断、处方、剂量、个体化用药建议；药膳内容禁止疗效保证
- 不为了凑数批量造低价值页——按 `AGENTS.md` 第 3.2 节"结构化准入门禁"判断后再建页

---

## 五、P2：站外权威（最大短板：权威媒体 = 0）

诊断读数：**自媒体 1 条（仅 GitHub）、权威媒体 0 条**。这是"竞品位势 30 分"的直接来源，也是唯一不能靠写代码解决的维度。

### 5.1 分层投放（由高到低，权威度递减）

| 层级 | 渠道示例 | 目标 | 备注 |
|---|---|---|---|
| 权威媒体 | 广西日报 / 南宁日报 / 新华网广西 / 人民网广西 | 让 AI 引用"有署名的第三方" | 走"AI+中医文化+获奖"新闻点 |
| 政务/文旅 | 广西文旅厅、南宁文旅、四城文旅局 | 为 `/town/city/{city}/` 提供可引用来源 | 与第四节 Q5 联动 |
| 行业垂直 | 中医药类媒体、TCM 学术/科普号 | 建立"可溯源学习工具"定位 | 弱化疗效、强调来源与边界 |
| 自媒体 | 小红书 / 微信公众号 / 视频号 / B站 | 铺量、制造提及 | **从个人号转向有品牌名的账号** |
| 知识问答 | 知乎 / 百度知道 | 直接命中 AI 检索 | 用实体页口径回答品牌词问题 |

### 5.2 五个可立即执行的动作

1. **一篇署名报道**：以「南宁 AI 团队把《本草纲目》药膳做成像素小镇，拿下 4 项全国奖项」为新闻点，投南宁日报 / 广西新闻网。
2. **四城文旅来源对接**：按 `docs/business/seo-launch-plan.md`，把南宁/防城港/桂林/玉林的城市页补齐政府来源后，反向 pitch 当地文旅局转发。
3. **知乎品牌词占位**：回答「本草纲目数智中医是什么」「有哪些靠谱的中医学习工具」——口径统一到 `/town/entity/`。
4. **公众号改名**：把内容账号名统一为「本草纲目数智中医」，简介挂官网 + 实体页链接（解决"自媒体 1 条"）。
5. **奖项页外链化**：把 4 项获奖逐一在主办方官网/公示页确认是否有可链接页面，争取成为第三方权威来源。

---

## 六、度量与复测

| 指标 | 定义 | 基线 | 目标 | 节奏 |
|---|---|---:|---:|---|
| 综合提及率 | 8 平台 × 15 问题命中率 | 10% (12/120) | 35% | 每季度 |
| 推荐主答案次数 | 进入首位/前三条次数 | 0 | ≥6 | 每季度 |
| 权威媒体条数 | 有署名的第三方报道 | 0 | ≥3 | 每月 |
| 品牌词错误归并率 | AI 把本实体混同李时珍集团的比例 | 高 | <10% | 每两周 |
| AI 引用来源 | 回答中是否引用 healgardens.com | 0 | ≥5 平台 | 每季度 |

- **每两周**：检索「本草纲目 / 药膳小镇 / healgardens」负面词与混同信号（沿用 `codex` 或 `hot-anomaly-monitor` 技能机制）
- **每季度**：用 `diag-output/` 的 4 阶段 JSON 复跑一遍，与本基线对比

---

## 七、需 Owner 决策 / 阻塞项

| # | 事项 | 说明 | 建议 |
|---|---|---|---|
| 1 | **最终品牌名** | 代码已收敛为「本草纲目数智中医」，但「本草纲目」是驰名商标（注册人李时珍医药集团，注册码 3429733） | 保留主名 + 用 `/town/entity/` 做归并声明（已建）；**不建议**再更名，成本高于收益 |
| 2 | **部署窗口** | 沙箱无法部署，需你本机执行 | 建议本周内完成 3.2 清单 |
| 3 | **GSC / Bing / 百度所有权** | 需你的账号 | 由你完成验证，我可代写提交清单 |
| 4 | **站外投入** | 权威媒体需 PR 资源或预算 | 先做零成本动作（知乎、公众号改名），再评估付费 |

---

## 八、本轮交付清单（已落盘）

```
ai-town/public/entity/index.html        # 新增：品牌实体主页
ai-town/public/entity/index.md          # 新增：实体页 Markdown 版（供 text/markdown 协商）
ai-town/public/knowledge/method/index.html|.md  # 新增：来源可信度方法（对冲 Q4）
ai-town/public/compare/index.html|.md           # 新增：工具选型指南（对冲 Q7）
ai-town/public/safety/index.html|.md            # 新增：安全边界公开承诺（对冲 Q8）
ai-town/index.html                      # 改：JSON-LD 升级为 @graph（Organization/WebSite/WebApplication）
ai-town/scripts/generate-city-pages.mjs # 改：sitemap 纳入 entity/method/safety/compare/about/awards；
                                        #     修复 19 处旧别名（og:site_name / isPartOf / title 等仍写「本草药膳小镇」）；
                                        #     知识卡库加入口指向方法页与安全页
ai-town/public/robots.txt               # 改：显式放行 16 个 AI 爬虫
ai-town/public/llms.txt                 # 改：补实体页 / 方法页 / 安全页 / 对比页 / 归并声明 / 技能 / 仓库
ai-town/public/about/index.html|.md     # 改：加实体页内链
ai-town/public/awards/index.html|.md    # 改：加实体页内链
ai-town/src/App.tsx                     # 改：首页页脚加「品牌说明」入口
docs/business/geo-optimization-plan.md  # 新增：本方案
```

## 九、本周 Checklist

- [ ] 本机跑 `deployment/build-production.sh` 并部署 → 验收线上 title/H1/JSON-LD
- [ ] 提交 GSC / Bing / 百度 sitemap
- [ ] 公众号改名 + 简介挂实体页链接
- [ ] 知乎占位回答 2 条（品牌词口径）
- [x] 新增 3 页：`/town/knowledge/method/`、`/town/compare/`、`/town/safety/`（**已完成，2026-09-28**，含 `.md` 孪生版与 sitemap）
- [ ] 为上述 3 页各写 1 条自媒体/知乎内容，把页面「引出去」（站内页不推广等于孤儿页）
