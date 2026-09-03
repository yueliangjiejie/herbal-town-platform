---
knowledge_id: review-nightly-2026-08-21
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-21
next_review_at: 2026-08-22
---

# 2026-08-21 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 未发现新增或变更的知识信源；收件箱、generated 和 raw 仍只有说明文件。
- 12 条 manifest 主文件与 9 个登记工件，共 21 个文件的 SHA-256 全部匹配；来源治理字段完整。
- 生产库 `knowledge_output_candidates` 为 0；测试库只有 3 条且均为 `status=1`，未读取正文、未摄取、未生成草稿。
- 未修改 manifest、原始信源、生产代码、数据库状态或公开发布状态。

## 结构化条目

本轮无通过价值门禁的新资料，未新增 wiki、KnowledgeItem、图谱关系或 NPC 成果候选。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 只有既有说明文件 | 不是新知识信源 |
| 14 个未登记扫描项 | 1 个 README 和 13 个 service 实现文件 | 项目说明或产品代码不构成城市、药膳或医疗事实信源 |
| 四城运行时 JSON/图片 | 与登记哈希一致 | 无新主张，既有内容仍待审核 |
| 测试库 3 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 价值判定依据

- 未发现新增的重要概念、可复用方法、典型案例、常用工具或明确再加工价值。
- 健康检查结果只用于治理审计和审核决策，不进入 NPC、公共检索或知识图谱。

## 成果候选

- 生产库已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 测试库待审核候选：3；未读取候选正文，未处理原始问题或个人健康资料。

## 冲突与缺口

1. **P0，水印与未审核暴露**：四城带“AI生成”水印 WebP 仍位于 `public/` 并被前端引用；来源仍为 `pending_review/internal_audit_only`。
2. **P0，疗效与体质判断文案**：三城仍存在未附逐条来源的药膳疗效表述；防城港、桂林、玉林运行时文案仍声称根据症状判断体质并推荐调理方向。
3. **P0，发布状态冲突**：`town_scene_contents.py` 仍以 `status=2` 创建内容，但来源是 `pending_review`。
4. **P1，城市事实与图片权利**：四城地标、饮食描述和地图图片仍缺官方一手来源、生成素材链及公开授权签收。
5. **P1，节气编辑字段**：日期基线可追溯，`food_theme` 与 `herb_focus` 仍需独立审核。
6. **P2，来源字段契约**：NPC 成果接口中 `source_ids` 与知识卡 ID 的语义仍需后端确认。
7. **P2，页面规范**：5 个既有主题页仍缺完整 frontmatter；部分主张仍需补原文位置。

## Lint 结果

- 来源与哈希：通过，12/12 主文件、9/9 工件匹配，治理字段完整。
- JSON 语法：通过。
- 价值门禁、NPC 受控输出与药膳投稿安全测试：7 passed；仅第三方 `crypt` 弃用警告。
- Markdown：15 个文件，0 断链；6 个主题页，0 孤儿页。
- 重复、冲突和过期：未创建重复来源或页面；既有冲突保留待审；无已批准页面超过复核期。
- 数据隔离与安全边界：通过；未摄取测试候选，未自动批准、发布、修改生产数据或写入个人健康资料。

## 待审核人清单

- **管理员/版权负责人（P0）**：隔离四城带水印公共预览，补齐生成工具、素材链、授权和无水印交付签收。
- **老中医（P0/P1）**：复核三城疗效表述、体质判断/推荐文案及节气食养、药材策划字段。
- **管理员/后端负责人（P0/P2）**：处理默认 `status=2` 冲突，确认 NPC `source_ids` 字段语义。
- **城市内容运营（P1）**：补齐四城地标、地方饮食及图片场景的官方一手来源。
- **知识运营（P2）**：补齐 5 个既有主题页的 frontmatter、原文位置和主张级证据。
