# Heal Gardens 商业化项目控制板

> 状态日期：2026-08-15。本文档是定价、SEO、冷启动和复盘的唯一事实源。未有真实后台证据的数据不得写成已验证事实。

## Project Launch Card

- 项目：Heal Gardens 本草纲目药膳小镇
- 生产域名：`https://healgardens.com`
- 当前定位：以可漫游像素小镇承载已审核的本草、节气和地方药膳文化学习，经方医馆作为独立学习工具。
- 主要市场：中国大陆中文用户；广西四城为首批内容样板。
- 当前商业状态：免费内测；未启用支付、订阅或广告。
- 约束：不把食品文化内容包装为诊断、处方或功效保证；未审核内容不公开；商业内容不影响 NPC 医疗结论或知识排名。

## 当前证据

| 事项 | 状态 | 证据/缺口 |
| --- | --- | --- |
| `/town/` 生产可访问 | verified | 2026-08-15 HTTP 200 |
| `/sitemap.xml` | missing | 2026-08-15 生产返回 404；本轮已在代码中补齐，待部署复验 |
| canonical / OG / JSON-LD | missing → implemented | 已在源码补齐，待部署复验 |
| 真实访问/页面浏览 | verified | Cloudflare Web Analytics 过去 24 小时：15 次访问、22 次页面浏览；样本很小 |
| 产品转化 | missing | Cloudflare 当前只验证页面分析，尚无季节挑战意向漏斗 |
| 现有 API 成本 | partial | 已知 NPC 有模型调用，未形成按功能/用户的成本报表 |
| 付费意愿 | missing | 已选“季节主题挑战”，尚未做真实候补名单实验 |
| 自动化回归 | verified | AI Town 85 项、后端/E2E 118 项、P0 地图 37 项均通过 |

## 阶段闸门

| 阶段 | 状态 | 通过条件 |
| --- | --- | --- |
| 产品和医疗边界 | partial | 现有安全边界已有；商业文案仍需逐条审查 |
| SEO 技术基础 | in_progress | 生产 sitemap/canonical/schema 复验通过，完成 GSC/Bing 站点验证 |
| 定价 | in_progress | 已建立案例、人群与价格带对标；¥39/季仅作不扣款意向实验，正式收款仍需履约成本和支付闭环 |
| 分析数据链路 | verified | Cloudflare Web Analytics 已有真实访问、页面浏览与 Core Web Vitals |
| 冷启动 | blocked | QA_GO + SEO_GO + Compliance_GO + Owner Review |
| 支付/广告 | blocked | 法务与广告合规、订单/退款/权益闭环、人工批准 |

## 当前任务板

| 优先级 | 任务 | Owner | 状态 | 验收 |
| --- | --- | --- | --- | --- |
| P0 | 补齐并部署 SEO 基础 | 开发 | in_progress | 生产 sitemap 200，两个公开页 canonical 正确 |
| P0 | 启用 Cloudflare Web Analytics | Owner | done | 后台已有真实访问、页面浏览和 Web Vitals |
| P1 | 优化首屏 LCP 和布局 CLS | 开发 | pending | LCP P75 < 2.5s，CLS P75 < 0.1，连续一周数据可复核 |
| P1 | 用候补名单验证“季节主题挑战” | 产品 | in_progress | 先有点击/留资数据，再开发支付 |
| P1 | 完成 2–3 个冷启动渠道素材 | 运营 | draft | 文案与实际功能一致，每条 UTM 可追踪 |
| P1 | 建立首周/周度复盘 | 产品 | draft | 基于真实数据输出 Iterate/Kill/Scale |

## 人工确认项

1. “季节主题挑战”的首轮主题与完整权益；当前 ¥39/季仅为意向测试价。
2. 候补登记收集邮箱还是手机号；中国大陆用户建议优先微信联系或手机号，但必须先完成隐私告知。
3. 任何公开发布、生产部署、付费提交或广告投放均需 Owner Review。

## 已确认决策

| 日期 | 决策 |
| --- | --- |
| 2026-08-15 | 首发用户为中国大陆中文用户 |
| 2026-08-15 | 首个付费意向测试为“季节主题挑战” |
| 2026-08-15 | 行为分析只选 Cloudflare Web Analytics，暂不并行接入其他工具 |
| 2026-08-15 | ¥39/季作为季节主题挑战意向实验价，不代表正式售价；先按卖点、人群、价格和成本四维校准 |
