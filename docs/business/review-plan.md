# 数据复盘与迭代机制

## 数据状态

所有指标只能使用以下四种状态：

- `verified`：已从真实后台或日志复核。
- `partial`：有部分证据，但口径或时间段不完整。
- `missing`：没有数据源或没有上报。
- `waiting_platform_refresh`：已正确提交，但平台尚未更新。

## 隐私优先的事件口径

| 事件 | 用途 | 禁止字段 |
| --- | --- | --- |
| `town_view` | 首页可用性 | 账号、健康信息 |
| `realtime_town_enter` | 实时小镇转化 | NPC 对话正文 |
| `canvas_town_enter` | 漫游转化 | 玩家自由文本 |
| `landmark_collect` | 内容价值 | 个人健康信息 |
| `npc_chat_started` | 对话功能使用 | 问题和回答正文 |
| `clinic_enter` | 医馆入口转化 | 辨证或症状内容 |
| `food_memory_submit` | 创作漏斗 | 食品图片原文与个人资料 |
| `intent_waitlist_submit` | 定价验证 | 除必要联系方式外的个人数据 |

## 漏斗

1. 访问 `/town/`
2. 进入实时小镇或漫游记
3. 收集地标或开始 NPC 交谈
4. 进入医馆、提交家乡药膳或完成回访
5. 登记付费意向（登录、通知联系方式和限定用途同意）

## 复盘节奏

- 首发 7 天：每日查白屏、资源 404、API 失败、NPC 无回复和关键入口失效。
- 每周：查流量来源、两类小镇进入率、地标收集率、NPC 交谈启动率、内容投稿成功率和 API 成本。
- 每月：将搜索曝光、渠道效率、产品留存、运营工时和模型成本合并复盘。

## Kill / Iterate / Scale

- **Kill**：数据链路已验证，经连续两轮有针对性修改仍无有效使用，且维护成本明显高于用户价值。
- **Iterate**：有使用但漏斗在某一步骤明显中断；每轮只做 1–3 个可验证改动。
- **Scale**：功能稳定、合规通过、留存/转化有连续真实数据，且单用户成本可控。

> Cloudflare Web Analytics 已验证正常采集。当前样本只有过去 24 小时 15 次访问、22 次页面浏览，不足以做 Kill/Iterate/Scale 结论。Cloudflare Web Analytics 首期用于验证页面访问和来源；产品细粒度事件如需新的采集方案，必须另行审批，不在本轮追加第二套分析工具。

## 周报模板

```markdown
# Heal Gardens 周报 YYYY-Www
- 数据状态：verified / partial / missing / waiting_platform_refresh
- 可用性：
- 流量与来源：
- 搜索曝光/点击：
- 产品漏斗：
- 内容与用户反馈：
- 模型/运营成本：
- P0/P1：
- 本周决策：Kill / Iterate / Scale / 数据不足
- 下周最多 3 个动作（Owner + 验收时间）：
```
