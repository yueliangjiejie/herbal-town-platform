---
knowledge_id: review-nightly-2026-08-14
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-14
next_review_at: 2026-08-15
---

# 2026-08-14 夜间知识库迭代审查

## 处理范围与增量结论

- 扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 相对 2026-08-13 23:06:45 CST 基线，无新增知识资料；12 条 manifest 主文件及实际登记的 5 个 PNG 工件哈希全部匹配，未发现需登记的新版本。此前审查报告中的“6 个 PNG 工件”是计数笔误，本报告按 manifest 中 5 个实际文件纠正，不改写历史日志。
- `clinic/backend/app/services/npc_guard.py` 新增 `compose_grounded_output`，属于 NPC 成果编排与安全边界实现，不是知识信源，不登记为知识来源或结构化页面。
- 生产库 `clinic/backend/nihaisha_tcm.db` 的 `knowledge_output_candidates` 为 0 条。测试库中的 14 条候选均为 `status=1`（待审核），不作为已通过成果摄取。
- 未修改原始信源、生产代码、数据库状态、来源清单或公开发布状态。

## 结构化条目

本轮无新增结构化知识条目。没有新增或变更信源，也没有 `status=2` 的已通过 NPC 成果；重复编译未变更内容不满足价值门禁。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| `knowledge/inbox/`、`generated/` 与 `raw/` | 仅目录说明，无新增资料或成果 | 不是新知识信源 |
| 12 条已登记来源与 5 个 PNG 工件 | 哈希未变 | 无新增主张或版本，不重复建页 |
| `npc_guard.py` 的成果编排函数 | 新增安全实现，只组合受控检索结果并附安全声明 | 实现代码不是城市、药膳或医疗事实证据 |
| 生产 `knowledge_output_candidates` | 0 条 | 无可脱敏编译的已通过成果 |
| 测试库 14 条 `status=1` 候选 | 不摄取 | 测试数据且未通过审核 |

## 价值判定依据

- 未发现新增重要概念、可复用知识方法、典型知识案例、常用知识工具，或明确用于写作、汇报、培训、决策的新信源内容。
- `compose_grounded_output` 与既有 NPC 知识成果闭环相符，但属于产品实现；将其编译成知识页会混淆代码审计与知识证据。
- 本报告用于审计和审核决策，进入 `reviews/`，但不作为 NPC、KnowledgeItem 或图谱知识候选。

## 成果候选

- 生产库已通过 NPC 成果候选（`status=2`）：0。
- 测试库待审核候选（`status=1`）：14，不摄取。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 未读取候选正文，未读取或写入原始用户问题、个人健康资料或其他敏感内容。

## 冲突与缺口

1. **P0，安全与未审核暴露，未解除**：防城港、桂林、玉林运行时 JSON 仍含未附逐条来源和老中医审核的疗效性表述。
2. **P0，发布状态冲突，未解除**：`town_scene_contents.py` 仍以 `status=2` 创建内容，而来源 `src-town-scene-catalog` 为 `pending_review`。本轮不修改生产逻辑，待管理员决定。
3. **P1，城市事实，未解除**：四城地标和地方饮食描述仍需政府或官方文旅一手来源。
4. **P1，地图权利与水印，未解除**：5 个 PNG 仅有哈希记录，未见授权凭证、人工水印检查和无水印生产签收；南宁两张 PNG 哈希相同也不能证明权利状态。
5. **P1，节气编辑字段，未解除**：节气日期基线可追溯至 `src-solar-terms-2026`，但 `food_theme` 与 `herb_focus` 仍需独立审核。
6. **P2，页面规范，未解除**：既有部分 wiki 页仍缺完整 frontmatter 或主张级来源位置，须由知识运营按来源逐页修订，不自动补猜。
7. **P2，成果编排字段语义，新增静态发现**：`compose_grounded_output` 当前以知识卡 `id` 同时填充 `knowledge_ids` 和 `source_ids`。若两者语义并不相同，可能削弱成果来源链；建议开发人员核对接口契约与测试，确认后再改生产代码。

## Lint 结果

- JSON 语法：通过。
- 来源清单：12 条记录治理字段完整；12 个主文件与实际登记的 5 个 PNG 工件哈希全部匹配。
- 价值门禁测试：通过（2 passed）。
- Markdown 链接：通过，未发现断链。
- 孤儿页：通过，主题页和本报告均可从 `index.md` 到达。
- 重复：未创建重复来源、知识页或 NPC 成果草稿。
- 冲突/过期：既有 2 个 P0、3 个 P1、1 个 P2 未解除；新增 1 个 P2 静态实现检查项；未发现新的过期知识项。
- 安全边界：未自动批准、发布或修改生产数据；未写入个人健康资料。

## 待审核人清单

- 老中医：三城疗效性药膳表述、节气食养与药材策划字段。
- 城市内容运营：四城地标事实、地方饮食习惯和官方一手来源。
- 管理员/版权负责人：PNG 授权、水印、公开目录暴露及 `status=2` 发布状态冲突。
- 知识运营：既有 wiki 的 frontmatter、原文位置和主张级证据补齐。
- 后端开发：核对成果中的 `source_ids` 是否应与 `knowledge_ids` 分离，并补充契约测试；确认前不修改生产实现。
