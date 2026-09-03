---
knowledge_id: review-nightly-2026-08-28
kind: review
status: pending_review
version: 1
source_ids: [src-ginger-food-safety-nansha-2026, src-food-drug-materials-nhc-2002, src-food-medicinal-materials-nhc-2019-6, src-food-medicinal-materials-nhc-2023-9, src-food-medicinal-materials-nhc-2024-4, src-chinese-pharmacopoeia-official-site]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-28
next_review_at: 2026-08-29
---

# 2026-08-28 23:00 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 与四城运行时目录。
- 相对 2026-08-27 23:57 CST 基线，发现食药物质目录、生姜学习页、药典核验结果、85 张派生运行时卡及其同步服务等真实增量；这些文件属于当前工作区既有未提交改动，本轮未覆盖其内容。
- manifest 从 13 条增至 19 条；新增 6 条外部来源均有治理字段，但只有 URL，没有不可变快照、内容 SHA-256 或逐条原文位置，来源登记尚未满足最低可复核门槛。
- 生产库与 e2e 库 `knowledge_output_candidates` 均为 0；测试库 8 条均为 `status=1`。未读取候选正文、未摄取、未生成 NPC 草稿。
- 未运行目录同步、未修改数据库状态、未发布、未 push、未创建 PR。

## 结构化条目

| 条目 | 价值判定 | 当前状态 |
|---|---|---|
| `food-medicinal-materials-106` 目录页及四批结构化目录 | 可复用目录、写作/培训/产品均有明确再加工价值 | `pending_review`；106 条计数与去重通过 |
| `herb-ginger-processing` 生姜页 | 典型食品安全学习卡，可复用于食材观察与安全培训 | `pending_review`；需补不可变来源快照和主张位置 |
| 药典核验结果与 85 张运行时卡 | 可复用工具和产品候选 | 当前文件标为 `approved`，但没有人工审核人证据，禁止进入发布层 |

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 仍只有说明文件 | 不是新知识信源 |
| `food_medicinal_catalog.py`、构建/核验脚本和测试 | 作为实现与验证证据记录 | 工具代码不是医疗、城市或食品事实信源 |
| 其它后端、小程序未提交改动 | 保留原状 | 与本轮知识治理范围重叠但不授权顺手修改生产实现 |
| 测试库 8 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 成果候选

- 生产库已通过 NPC 成果候选：0；e2e 库候选：0。
- 测试库待审候选：8；均为 `status=1`，未读取正文或个人健康资料。
- 新建 `knowledge/inbox/generated/` 草稿：0。

## 冲突与缺口

1. **P0，自动批准/公开门禁冲突**：`food_medicinal_cards.json` 将 85 张新卡标为 `approved`，`reviewed_at=2026-08-28` 但没有 `reviewed_by`；`food_medicinal_catalog.py` 会把它们同步为 `KnowledgeItem.status=2`，`town.py` 又直接加入 NPC 的 `APPROVED_KNOWLEDGE`。这与“所有新内容保持 draft 或 pending_review、不得自动批准或发布”直接冲突。
2. **P0，来源状态向下游越级**：药典平台来源仍为 `pending_review`，四批目录总页也为 `pending_review`，派生的 85 张卡却升级为 `approved`；精确名称命中不能替代基原、部位、食品边界和人工审核。
3. **P0，来源不可复核**：6 条新增外部来源只有 URL，没有保存不可变原始快照与 SHA-256；manifest 也没有这些来源的 `sha256`。当前网络页面变化后无法复现本次依据。
4. **P0，已登记信源哈希漂移**：`src-seed-knowledge` 登记 SHA-256 为 `8524...b14e`，当前 `seed.py` 为 `cb01...6b20`。变更包含目录同步接入；在审核前不得把新哈希静默覆盖为已登记基线。
5. **P0，既有公开暴露未解除**：英文卡待审公开暴露、四城带“AI生成”水印预览、三城症状判断体质/药膳调理推荐、`town_scene_contents.py` 默认 `status=2` 仍存在。
6. **P1，派生文件未登记**：`food_medicinal_materials_106.json`、核验 JSON 和 `food_medicinal_cards.json` 有当次 SHA-256，但尚未作为 manifest artifact 登记版本、派生链、状态和公开范围。
7. **P1，人工审核责任缺失**：85 张卡需要知识运营逐条核对目录批次、药典身份/形态与食品边界；食品安全负责人核对限量和适用条件；老中医核对是否误导为药用建议；管理员最后决定是否发布。
8. **P2，页面规范**：5 个既有主题页仍缺完整 frontmatter；本轮新增两页格式完整。

## Lint 结果

- 来源治理字段：19/19 条完整；本地主文件与登记工件共检查 22 个，21 个匹配，`src-seed-knowledge` 1 个哈希不匹配；6 个远程来源缺快照哈希。
- 派生文件当次哈希：目录 `02018c5b...6e05`；药典核验 `3a7ac674...2cfef`；85 张卡 `1459ec00...f8b`。这些是审计证据，不等于来源登记或批准。
- JSON：manifest、目录、核验结果和运行时卡均可解析。
- 目录结构：四批分别为 87、6、9、4 条，共 106 条且不重复；2019 年 6 条保留“仅作为香辛料和调味品使用”边界。
- 测试：价值门禁、目录结构、NPC 受控输出、药膳投稿及公开知识/TCM 卡共 11 passed；仅第三方 `crypt` 弃用警告。
- Markdown：23 个文件（含本报告），0 断链；8 个主题页，0 孤儿；5 个既有主题页缺 frontmatter。
- Git：`git diff --check` 通过；工作区已有多项未提交改动，本轮只追加本报告、日志和索引入口。

## 待审核人清单

- **管理员/后端负责人（P0）**：在人工审核完成前，阻止 85 张卡同步为 `status=2`，并从 NPC `APPROVED_KNOWLEDGE` 中隔离。
- **知识运营（P0/P1）**：为 6 条外部来源保存不可变快照、SHA-256 和主张级位置；登记 3 个派生文件及完整派生链。
- **知识运营/药典审核人（P0/P1）**：逐条复核 85 个精确名称匹配及 21 个待审项，明确别名、形态、基原、药用/可食部位和版次。
- **食品安全负责人（P1）**：逐批核对食品使用边界、污染物/限量、鲜干折算、适用人群与现行法规。
- **老中医（P0/P1）**：确认卡片没有从药典功能主治、炮制或用量推导个人食疗和治疗建议。
- **管理员/版权负责人（P0）**：继续处理英文卡与带水印资源公开暴露；保留隔离和审核记录。
- **城市内容运营/后端负责人（P0/P1）**：处理三城体质判断文案与 `town_scene_contents.py` 默认批准状态。
