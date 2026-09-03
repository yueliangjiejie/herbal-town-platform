---
knowledge_id: review-nightly-2026-08-22
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-tcm-cards-en-v1, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-22
next_review_at: 2026-08-23
---

# 2026-08-22 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic 数据/服务与四城运行时目录。
- 发现 1 个基线后新增且未登记的派生知识数据源：`clinic/backend/app/data/tcm_cards_en.json`，含 5 张英文 TCM 文化卡。
- 已登记 `src-tcm-cards-en-v1`、版本 `git-955db44`、SHA-256、权利状态、C 级证据与 `internal_audit_only`范围；原文件未改动。
- 生产库 `knowledge_output_candidates` 为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取。
- 未修改生产代码、数据库状态、原始信源或公开发布状态。

## 结构化条目

| 条目 | 价值判定 | 本轮处理 |
|---|---|---|
| `src-tcm-cards-en-v1` | 同时供 API、静态页和 sitemap 复用，具有明确再加工与审核价值 | 登记 manifest，保持 `pending_review/internal_audit_only`；不另建重复主题页 |

本轮未新建 KnowledgeItem、图谱候选关系或 NPC 成果候选。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 只有既有说明文件 | 不是新知识信源 |
| 既有数据与 service 实现 | 未发现其他未登记知识增量 | 产品代码不构成城市、药膳或医疗事实信源 |
| 四城运行时 JSON/图片 | 与登记哈希一致 | 无新主张，既有内容仍待审核 |
| 测试库 8 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 价值判定依据

- 英文卡是多个公开界面的共享数据源，满足“明确再加工价值”，需要可追溯登记和独立审核。
- 卡片已自带文化学习安全边界，但 `base_id` 不等于主张级 `source_id`；在映射、版本和英文通读证据补齐前，不能按已批准知识处理。
- 无新主张的说明文件、代码和待审测试候选不满足结构化准入条件。

## 成果候选

- 生产库已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 测试库待审候选：8；未读取候选正文，未处理原始问题或个人健康资料。

## 冲突与缺口

1. **P0，英文卡审核状态与公开暴露**：共享 JSON 已被公开 API/静态页使用，但 manifest 仅能登记为 `pending_review/internal_audit_only`；既有日志的“已审核知识卡改编”不足以证明英文全文已逐条获批。
2. **P0，水印与未审核暴露**：四城带“AI生成”水印 WebP 仍位于 `public/` 并被前端引用。
3. **P0，疗效与体质判断文案**：三城药膳疗效、防城港/桂林/玉林体质判断与调理推荐文案仍缺逐条来源和老中医复核。
4. **P0，发布状态冲突**：`town_scene_contents.py` 仍默认以 `status=2` 创建内容，与来源 `pending_review` 冲突。
5. **P1，城市事实与图片权利**：四城地标、饮食描述、地图素材链与公开授权仍缺一手证据。
6. **P1，节气策划字段**：日期基线可追溯，`food_theme` 与 `herb_focus` 仍需独立审核。
7. **P2，NPC 来源字段契约**：`source_ids` 与知识卡 ID 的语义仍需后端确认。
8. **P2，页面规范**：5 个既有主题页仍缺完整 frontmatter，部分主张需补原文位置。

## Lint 结果

- 来源与哈希：通过，13/13 主文件、9/9 工件匹配，治理字段完整。
- JSON 语法：通过。
- 价值门禁、NPC 受控输出、药膳投稿与公开 TCM 卡测试：8 passed；仅第三方 `crypt` 弃用警告。
- Markdown：16 个文件，0 断链；6 个主题页，0 孤儿页。
- 重复、冲突和过期：未创建重复主题页；新增英文卡状态冲突与既有冲突已保留待审；无已批准页面超过复核期。
- 数据隔离与安全边界：未摄取测试候选，未自动批准、发布、修改生产数据或写入个人健康资料。

## 待审核人清单

- **管理员/内容负责人（P0）**：在英文全文审核和源卡证据映射完成前，确认 `/api/town/public/tcm-cards` 与 `/tcm/` 的隔离或下线方案。
- **英文内容运营（P0/P1）**：逐卡通读 5 张英文卡，核对 `base_id`、来源卡版本、文化表述与安全提示。
- **知识运营（P1/P2）**：补齐英文卡主张级 source_id/位置映射，并补齐 5 个既有主题页的 frontmatter。
- **管理员/版权负责人（P0）**：隔离四城带水印公开预览，补齐素材链、授权与无水印交付签收。
- **老中医（P0/P1）**：复核疗效、体质判断/调理推荐与节气食养策划字段。
- **后端负责人（P0/P2）**：处理默认 `status=2` 冲突，确认 NPC `source_ids` 字段语义。
- **城市内容运营（P1）**：补齐四城地标、地方饮食和图片场景的官方一手来源。
