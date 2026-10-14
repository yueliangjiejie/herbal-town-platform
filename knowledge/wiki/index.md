# 本草纲目药膳小镇知识索引

> 首版索引：2026-08-12。这里列出当前生产资料的编译入口；状态以来源清单和数据库审核状态为准。

## 主题索引

| 主题 | 编译页 | 当前状态 | 主要来源 |
|---|---|---|---|
| 经方与药材 | [entities/经方与药材.md](entities/经方与药材.md) | pending_review | `src-seed-knowledge`、`src-graph-catalog` |
| 生姜食材与处理 | [entities/生姜.md](entities/生姜.md) | pending_review | `src-ginger-food-safety-nansha-2026`、`src-food-drug-materials-nhc-2002` |
| 食药物质目录（106条） | [entities/食药物质目录-106.md](entities/食药物质目录-106.md) | pending_review | 四批国家卫健委/市场监管总局公告、`src-chinese-pharmacopoeia-official-site` |
| 28 脉 | [entities/二十八脉.md](entities/二十八脉.md) | pending_review | `src-seed-knowledge` |
| 2026 节气 | [concepts/节气-2026.md](concepts/节气-2026.md) | date approved / editorial pending | `src-solar-terms-2026` |
| 南宁药膳小镇 | [city/nanning.md](city/nanning.md) | pending_review | `src-town-scene-catalog`、`src-city-assets-nanning` |
| 广西四城资产 | [city/guangxi-four-cities.md](city/guangxi-four-cities.md) | pending_review | 四城城市资产 manifest |
| 桂林山水与地方饮食 | [city/guilin.md](city/guilin.md) | pending_review | 选定第一版原图、文旅部象山与恭城资料、广西人大网 |
| 知识图谱 | [concepts/知识图谱.md](concepts/知识图谱.md) | pending_review | `src-graph-catalog` |

## 迭代入口

- 新资料：`knowledge/inbox/`
- 来源登记：`knowledge/manifests/sources.json`
- 原始资料说明：`knowledge/raw/README.md`
- 迭代日志：[log.md](log.md)
- 待处理冲突与审核说明：`knowledge/wiki/reviews/`
- 最新发布门禁审查：[reviews/2026-09-03-food-medicinal-review-gate.md](reviews/2026-09-03-food-medicinal-review-gate.md)
- 历史夜间审查：[2026-09-01](reviews/2026-09-01-nightly-knowledge-review.md)、[2026-08-31](reviews/2026-08-31-nightly-knowledge-review.md)、[2026-08-30](reviews/2026-08-30-nightly-knowledge-review.md)、[2026-08-29](reviews/2026-08-29-nightly-knowledge-review.md)、[2026-08-28](reviews/2026-08-28-nightly-knowledge-review.md)、[2026-08-27](reviews/2026-08-27-nightly-knowledge-review.md)、[2026-08-25](reviews/2026-08-25-nightly-knowledge-review.md)、[2026-08-24](reviews/2026-08-24-nightly-knowledge-review.md)、[2026-08-23](reviews/2026-08-23-nightly-knowledge-review.md)、[2026-08-22](reviews/2026-08-22-nightly-knowledge-review.md)、[2026-08-21](reviews/2026-08-21-nightly-knowledge-review.md)、[2026-08-16 23:00](reviews/2026-08-16-2300-nightly-knowledge-review.md)、[2026-08-16 12:00](reviews/2026-08-16-nightly-knowledge-review.md)、[2026-08-14](reviews/2026-08-14-nightly-knowledge-review.md)、[2026-08-13](reviews/2026-08-13-nightly-knowledge-review.md)、[2026-08-12](reviews/2026-08-12-nightly-knowledge-review.md)

## 发布规则

本索引中的 `pending_review` 页面不得直接作为 NPC 事实、公共 API 或图谱发布内容。发布前必须有来源位置、证据等级、审核人、审核时间和回滚版本。
