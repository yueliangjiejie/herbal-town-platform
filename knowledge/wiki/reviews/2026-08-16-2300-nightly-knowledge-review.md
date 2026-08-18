---
knowledge_id: review-nightly-2026-08-16-2300
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-16
next_review_at: 2026-08-17
---

# 2026-08-16 23:00 夜间知识库迭代审查

## 处理范围与增量结论

- 扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 相对 2026-08-16 12:08:10 CST 基线，无新增或变更的知识信源；时间较新的文件仅为 Python 字节码缓存，不登记为来源。
- 12 条 manifest 主文件与 9 个登记工件 SHA-256 全部匹配；来源治理字段完整。
- 生产库 `knowledge_output_candidates` 为 0 条；测试库 16 条均为 `status=1`，未读取正文、未摄取、未生成草稿。
- 未修改 manifest、原始信源、生产代码、数据库状态或公开发布状态。

## 结构化条目

本轮为无新增资料健康检查，未新增 wiki、KnowledgeItem、图谱关系或 NPC 成果候选。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 仅有既有说明文件 | 不是新知识信源 |
| `clinic/backend/app/data/`、`services/` | 无内容变更；仅字节码缓存时间变化 | 缓存不是事实证据或可复用知识 |
| 四城运行时 JSON/图片 | 与登记哈希一致 | 没有新增主张，既有内容仍待审核 |
| 测试库 16 条候选 | 全部 `status=1` | 非生产且未通过，不得进入知识编译 |

## 价值判定依据

- 未发现新增重要概念、可复用方法、典型案例、常用工具或明确再加工价值。
- 健康检查结果仅用于治理审计和后续审核决策，不进入 NPC、公共检索或知识图谱。

## 成果候选

- 生产库已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 测试库待审核候选：16；未读取候选正文，未处理原始问题或个人健康资料。

## 冲突与缺口

1. **P0，水印与未审核暴露，未解除**：四城带“AI生成”水印 WebP 仍位于 `public/` 并被前端引用；来源状态为 `pending_review/internal_audit_only`。
2. **P0，疗效与未审核暴露，未解除**：防城港、桂林、玉林运行时 JSON 仍含未附逐条来源和老中医审核的疗效性表述。
3. **P0，发布状态冲突，未解除**：`town_scene_contents.py` 仍以 `status=2` 创建内容，但来源为 `pending_review`。
4. **P1，城市事实与图片权利，未解除**：四城地标、饮食描述和地图图片仍缺官方一手来源、生成素材链及公开授权签收。
5. **P1，节气编辑字段，未解除**：日期基线可追溯，`food_theme` 与 `herb_focus` 仍需独立审核。
6. **P2，来源字段契约，未解除**：NPC 成果接口仍将知识卡 ID 同时作为 `knowledge_ids` 与 `source_ids` 返回。
7. **P2，页面规范，未解除**：部分既有 wiki 页仍缺完整 frontmatter 或主张级来源位置。

## Lint 结果

- 来源与哈希：通过，12/12 主文件、9/9 工件匹配，治理字段完整。
- JSON 语法：通过。
- 价值门禁测试：通过（2 passed）。
- NPC 与药膳投稿安全测试：通过（5 passed；仅第三方 `crypt` 弃用警告）。
- Markdown 断链与孤儿页：通过。
- 重复与冲突：未创建重复来源或页面；既有冲突保留在本报告。
- 数据隔离：通过；生产候选 0，测试候选未摄取。
- 安全边界：通过；未自动批准、发布、改生产数据或写入个人健康资料。

## 待审核人清单

- **管理员/版权负责人（P0）**：隔离四城带水印公共预览，补齐生成工具、素材链、授权和无水印交付签收。
- **老中医（P0/P1）**：复核三城疗效性药膳表述及节气食养、药材策划字段。
- **管理员/后端负责人（P0/P2）**：处理默认 `status=2` 冲突；确认 NPC `source_ids` 字段语义。
- **城市内容运营（P1）**：补齐四城地标、地方饮食及图片场景的官方一手来源。
- **知识运营（P2）**：补齐既有 wiki 的 frontmatter、原文位置和主张级证据。
