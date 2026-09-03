---
knowledge_id: review-nightly-2026-08-27
kind: review
status: pending_review
version: 2
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-tcm-cards-en-v1, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-27
next_review_at: 2026-08-28
---

# 2026-08-27 23:00 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 与四城运行时目录。
- 23:57 CST 复查相对同日 12:04 CST 草稿，没有新增或变更的知识信源；相关路径没有新提交或较新文件。
- 13 条 manifest 主文件与 9 个登记工件 SHA-256 全部匹配；无需更新来源版本或登记重复来源。
- 生产库与 e2e 库 `knowledge_output_candidates` 均为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取、未生成草稿。
- 未修改 manifest、原始信源、生产代码、数据库状态或公开发布状态。

## 结构化条目

本轮新增结构化条目：0。没有新资料通过价值门禁，未新建 wiki 主题页、KnowledgeItem、图谱候选关系或 NPC 成果候选。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 只有既有说明文件 | 不是新知识信源 |
| 14 个未登记扫描项 | 均为既有 README 或 service 实现 | 产品代码不构成城市、药膳或医疗事实信源 |
| 四城运行时 JSON 与图片 | 与登记哈希一致 | 无新主张，不重复建页 |
| 测试库 8 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 价值判定依据

- 说明文件、未变更的运行时内容和实现代码不提供新的可复核主张。
- 测试库待审候选不是已通过成果，不能形成 `inbox/generated/` 草稿。
- 既有英文卡、四城内容和主题页已有登记或审查入口；本轮无新证据，不制造重复知识页。

## 成果候选

- 生产库已通过 NPC 成果候选：0。
- 新建 `knowledge/inbox/generated/` 草稿：0。
- 测试库待审候选：8；未读取候选正文，未处理原始问题或个人健康资料。

## 冲突与缺口

1. **P0，英文卡审核状态与公开暴露**：`tcm_cards_en.json` 仍由 `/api/town/public/tcm-cards` 使用，但来源仍是 `pending_review/internal_audit_only`；尚无英文全文逐条审核和主张级证据映射。
2. **P0，水印与未审核暴露**：四城带“AI生成”水印 WebP 仍位于 `public/`，且 `CityCustomizationPanel.tsx` 仍直接引用。
3. **P0，体质判断与调理推荐**：防城港、桂林、玉林运行时文案仍声称依据症状判断体质并推荐药膳调理方向，缺老中医复核和主张级来源。
4. **P0，发布状态冲突**：`town_scene_contents.py` 仍以 `status=2` 创建内容，与来源 `pending_review` 冲突。
5. **P1，城市事实与图片权利**：四城地标、饮食描述、地图素材链与公开授权仍缺一手证据。
6. **P1，节气策划字段**：日期基线可追溯，`food_theme` 与 `herb_focus` 仍需独立审核。
7. **P2，NPC 来源字段契约**：`source_ids` 与知识卡 ID 的语义仍需后端确认。
8. **P2，页面规范**：5 个既有主题页仍缺完整 frontmatter，部分主张需补原文位置。

## Lint 结果

- 来源与哈希：通过，13/13 主文件、9/9 工件匹配，13 条来源治理字段完整。
- JSON 语法：manifest 读取通过；登记 JSON 文件哈希未变化。
- 价值门禁、NPC 受控输出、药膳投稿与公开知识/TCM 卡测试：9 passed；仅第三方 `crypt` 弃用警告。
- Markdown：20 个文件（含本报告），0 断链；6 个主题页，0 孤儿页。
- 页面规范：5 个既有主题页缺 frontmatter，继续列为 P2，未在无新来源时顺手改写。
- 重复、冲突和过期：未创建重复主题页；既有冲突继续保留；无已批准页面超过复核期。
- 数据隔离与安全边界：未摄取测试候选，未自动批准、发布、修改生产数据或写入个人健康资料。
- Git：`git diff --check` 通过；未 push、未创建 PR。
- 执行说明：两次初始验证命令分别因 zsh 空 glob、测试路径/PYTHONPATH 配置错误而提前失败；修正命令后数据库查询、9 项测试及上述 lint 均完成，失败尝试未产生文件修改。

## 待审核人清单

- **管理员/内容负责人（P0）**：在英文全文审核和证据映射完成前，确认公开 TCM 卡 API/静态页的隔离或下线方案。
- **英文内容运营（P0/P1）**：逐卡通读 5 张英文卡，核对 `base_id`、源卡版本、文化表述与安全提示。
- **管理员/版权负责人（P0）**：隔离四城带水印公开预览，补齐素材链、授权与无水印交付签收。
- **老中医（P0/P1）**：复核三城体质判断/调理推荐、药膳疗效及节气食养策划字段。
- **后端负责人（P0/P2）**：处理默认 `status=2` 冲突，确认 NPC `source_ids` 字段语义。
- **城市内容运营（P1）**：补齐四城地标、地方饮食和图片场景的官方一手来源。
- **知识运营（P1/P2）**：补齐英文卡主张级来源映射和 5 个既有主题页的 frontmatter。
