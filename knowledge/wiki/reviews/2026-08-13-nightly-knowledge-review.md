---
knowledge_id: review-nightly-2026-08-13
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-13
next_review_at: 2026-08-14
---

# 2026-08-13 夜间知识库迭代审查

## 处理范围与增量结论

- 扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 相对 2026-08-12 23:06:45 CST 基线，无新增收件箱资料；12 条 manifest 来源及 6 个 PNG 工件哈希全部匹配，未发现需登记的新版本。
- 查询 `clinic/backend/nihaisha_tcm.db` 的 `knowledge_output_candidates`，表为空，因此没有已通过 NPC 成果可转为下一轮待复核草稿。
- 未修改原始信源、生产代码、数据库状态、来源清单或公开发布状态。

## 结构化条目

本轮无新增结构化知识条目。原因是没有新增或变更信源，也没有已通过 NPC 成果候选；为未变更内容重复建页不满足价值门禁。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| `knowledge/inbox/` 与 `knowledge/inbox/generated/` | 仅有目录说明，无新增资料或成果 | 不是新知识信源 |
| 12 条已登记来源与 6 个 PNG 工件 | 哈希未变 | 无新增主张或版本，不重复建页 |
| `clinic/backend/app/services/` | 已登记文件未变，其余为通用实现 | 代码不等于知识证据，且无新的明确再加工价值 |
| `knowledge_output_candidates` | 表为空 | 无可脱敏编译的已通过成果 |

## 价值判定依据

- 未发现新增重要概念、可复用方法、典型案例、常用工具或明确用于写作、汇报、培训、决策的新内容。
- 本轮健康检查报告本身用于审计和审核决策，因此进入 `reviews/`；它不作为 NPC、KnowledgeItem 或图谱知识候选。

## 成果候选

- 已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 未读取或写入原始用户问题、个人健康资料或其他敏感内容。

## 冲突与缺口

1. **P0，安全与未审核暴露，未解除**：防城港、桂林、玉林运行时 JSON 仍含未附逐条来源和老中医审核的疗效性表述。
2. **P0，发布状态冲突，未解除**：`town_scene_contents.py` 仍以 `status=2` 创建内容，而来源 `src-town-scene-catalog` 为 `pending_review`。本轮不修改生产逻辑，待管理员决定。
3. **P1，城市事实，未解除**：四城地标和地方饮食描述仍需政府或官方文旅一手来源。
4. **P1，地图权利与水印，未解除**：PNG 仅有哈希记录，未见授权凭证、人工水印检查和无水印生产签收；南宁两张 PNG 哈希相同也不能证明权利状态。
5. **P1，节气编辑字段，未解除**：节气日期基线可追溯至 `src-solar-terms-2026`，但 `food_theme` 与 `herb_focus` 仍需独立审核。
6. **P2，页面规范，未解除**：既有部分 wiki 页仍缺完整 frontmatter 或主张级来源位置，须由知识运营按来源逐页修订，不自动补猜。

## Lint 结果

- JSON 语法：通过。
- 来源清单：12 条记录必填治理字段完整；主文件与 6 个工件哈希全部匹配。
- 价值门禁测试：通过（2 passed）。
- Markdown 链接：通过，未发现断链。
- 孤儿页：通过，主题页和本报告均可从 `index.md` 到达。
- 重复：未创建重复来源、知识页或 NPC 成果草稿。
- 冲突/过期：既有 2 个 P0、3 个 P1、1 个 P2 未解除；本轮未发现新的过期项。
- 安全边界：未自动批准、发布或修改生产数据；未写入个人健康资料。

## 待审核人清单

- 老中医：三城疗效性药膳表述、节气食养与药材策划字段。
- 城市内容运营：四城地标事实、地方饮食习惯和官方一手来源。
- 管理员/版权负责人：PNG 授权、水印、公开目录暴露及 `status=2` 发布状态冲突。
- 知识运营：既有 wiki 的 frontmatter、原文位置和主张级证据补齐。
