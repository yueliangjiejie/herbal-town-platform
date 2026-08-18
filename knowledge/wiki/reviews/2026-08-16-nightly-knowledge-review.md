---
knowledge_id: review-nightly-2026-08-16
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

# 2026-08-16 夜间知识库迭代审查

## 处理范围与增量结论

- 扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 相对 2026-08-14 23:04:16 CST 基线，无新增收件箱或原始资料；12 条 manifest 主文件与既有 5 个 PNG 工件哈希匹配。
- 新增四城 `previews/*.webp` 派生工件，均为 608×416，已按各自 `src-ai-town-runtime-*` 来源登记 SHA-256；来源状态继续保持 `pending_review`、`internal_audit_only`。
- 新增 `food_memory_review.py` 为投稿规则预审实现，不是知识信源，仅记日志。
- 生产库 `clinic/backend/nihaisha_tcm.db` 的 `knowledge_output_candidates` 无任何记录；测试库有 16 条 `status=1` 候选，不摄取、不读取正文、不生成成果草稿。
- 未修改原始信源、生产代码、数据库状态或公开发布状态。

## 结构化条目

本轮无新增 wiki、KnowledgeItem、图谱或 NPC 成果候选。四城 WebP 是既有城市运行时来源的派生预览资产，只补充来源工件登记；预审服务代码不构成事实或医疗证据。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| `knowledge/inbox/`、`generated/`、`raw/` | 仅有说明文件，无新增资料 | 不是新知识信源 |
| `food_memory_review.py` | 新增投稿规则预审 | 产品安全实现，不是城市、药膳或医疗事实证据 |
| 四城 WebP 预览图 | 登记为既有来源的派生工件 | 不包含可独立复用的新主张，且版权、水印和事实仍待审 |
| 测试库 16 条候选 | 全部 `status=1` | 非生产数据且未通过，不得进入知识编译流程 |

## 价值判定依据

- 未发现新增重要概念、可复用知识方法、典型知识案例、常用知识工具或明确可供写作、汇报、培训、决策复用的新内容。
- 四城 WebP 的治理信息对版权和发布决策有价值，因此登记哈希并进入审查报告；不为每张图创建低价值知识页。
- 本报告用于审计和人工审核，不进入 NPC、公共检索或知识图谱。

## 成果候选

- 生产库已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 测试库待审核候选：16，仅用于测试隔离核验。
- 未读取候选正文，未处理原始用户问题或个人健康资料。

## 冲突与缺口

1. **P0，水印与未审核暴露，新增**：四城 WebP 右下角均可见“AI生成”水印，文件位于 `public/` 且被 `CityCustomizationPanel.tsx` 直接引用；当前来源仍为 `pending_review/internal_audit_only`，不得视为已获公开授权。
2. **P0，疗效与未审核暴露，未解除**：防城港、桂林、玉林运行时 JSON 仍含未附逐条来源和老中医审核的疗效性表述。
3. **P0，发布状态冲突，未解除**：`town_scene_contents.py` 仍以 `status=2` 创建内容，而 `src-town-scene-catalog` 为 `pending_review`。
4. **P1，城市事实与图片权利，未解除**：四城地标、地方饮食描述和全部地图图片仍缺官方一手事实来源、生成工具/素材链与公开使用授权签收。
5. **P1，节气编辑字段，未解除**：日期基线可追溯，但 `food_theme` 与 `herb_focus` 仍需独立审核。
6. **P2，来源字段契约，未解除**：NPC 成果接口仍将知识卡 ID 同时作为 `knowledge_ids` 和 `source_ids` 返回，需产品与后端确认字段语义。
7. **P2，页面规范，未解除**：部分既有 wiki 页仍缺完整 frontmatter 或主张级来源位置。

## Lint 结果

- JSON 语法：通过。
- 来源清单：12 条记录治理字段完整；12/12 主文件、9/9 工件哈希匹配。
- 图片检查：4/4 新 WebP 尺寸为 608×416；4/4 可见 AI 生成水印。
- 价值门禁测试：通过（2 passed）。
- NPC 与药膳投稿安全测试：通过（5 passed，1 条第三方 `crypt` 弃用警告）。
- Markdown 链接：通过，未发现断链。
- 孤儿页：通过，主题页与本报告可从 `index.md` 到达。
- 重复：未创建重复来源、知识页或 NPC 成果草稿。
- 数据隔离：生产候选 0；测试库候选未摄取。
- 安全边界：未自动批准、发布、改生产数据或写入个人健康资料。

## 待审核人清单

- **管理员/版权负责人（P0）**：先下线或隔离四城带水印 WebP 的公共引用，并核验生成工具、素材来源、授权与无水印交付件。
- **老中医（P0/P1）**：复核三城疗效性药膳表述及节气食养、药材策划字段。
- **管理员/后端负责人（P0/P2）**：处理 `town_scene_contents.py` 默认 `status=2` 冲突；确认 NPC `source_ids` 字段契约。
- **城市内容运营（P1）**：补齐四城地标、地方饮食和图片场景的官方一手来源。
- **知识运营（P2）**：补齐既有 wiki 的 frontmatter、原文位置与主张级证据。
