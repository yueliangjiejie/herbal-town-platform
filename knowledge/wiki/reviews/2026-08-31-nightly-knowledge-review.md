---
knowledge_id: review-nightly-2026-08-31
kind: review
status: pending_review
version: 1
source_ids: [src-ginger-food-safety-nansha-2026, src-food-drug-materials-nhc-2002, src-food-medicinal-materials-nhc-2019-6, src-food-medicinal-materials-nhc-2023-9, src-food-medicinal-materials-nhc-2024-4, src-chinese-pharmacopoeia-official-site]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-31
next_review_at: 2026-09-01
---

# 2026-08-31 23:00 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 与四城运行时目录。
- 相对 2026-08-31 00:14 CST 基线，无新增或变更知识信源；新增时间的 `google_identity.py` 及字节码缓存属登录实现与运行工件，不作为知识来源。收件箱、generated 与 raw 仍只有说明文件。
- manifest 仍为 19 条且治理字段完整。检查 22 个登记本地文件/工件，21 个哈希匹配，`src-seed-knowledge` 的 `seed.py` 仍是已知哈希漂移；6 条远程来源仍缺不可变快照和 SHA-256。
- 生产库与 e2e 库 `knowledge_output_candidates` 均为 0；测试库由 8 条增至 9 条，全部为 `status=1`。未读取候选正文、未摄取、未生成草稿。
- 未运行食药目录同步，未修改数据库、原始信源、生产代码或公开状态，未 push、未创建 PR。

## 结构化条目

- 本轮新增结构化条目：0。
- 判定依据：没有真实新增或变更信源，也没有已通过 NPC 成果；登录实现、缓存和未审测试候选不满足知识价值门禁。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 仍只有说明文件 | 不是新知识信源 |
| `google_identity.py` 与 `__pycache__` | 登录实现与运行缓存 | 无知识主张或再加工价值 |
| 目录、核验、同步服务与四城内容 | 相对基线无变化 | 既有审核风险不重复建页 |
| 测试库 9 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 成果候选

- 生产库已通过 NPC 成果候选：0；e2e 库候选：0。
- 测试库待审候选：9；均为 `status=1`，未读取正文或个人健康资料。
- 新建 `knowledge/inbox/generated/` 草稿：0。

## 冲突与缺口

1. **P0，自动批准/公开门禁冲突未解除**：85 张食药物质卡仍全部标为 `approved`，0 张有 `reviewed_by`；同步服务仍会写入 `KnowledgeItem.status=2`，并由 `town.py` 加入 NPC 与公共知识卡链。人工审核完成前禁止运行同步或发布。
2. **P0，来源状态向下游越级未解除**：上游目录与药典来源仍含 `pending_review`，派生卡却为 `approved`；名称命中不能替代基原、部位、食品边界和人工审核。
3. **P0，来源不可复核未解除**：6 条远程来源只有 URL，没有不可变快照与 SHA-256。
4. **P0，已登记信源哈希漂移未解除**：`src-seed-knowledge` 登记哈希为 `8524...b14e`，当前 `seed.py` 为 `cb01...6b20`；不得静默覆盖登记基线。
5. **P0，既有公开暴露未解除**：英文卡待审公开暴露、四城带“AI生成”水印预览、三城症状判断体质/调理推荐文案，以及 `town_scene_contents.py` 默认 `status=2` 仍存在。
6. **P1，派生链登记缺口未解除**：目录 JSON、药典核验 JSON、85 张卡 JSON 尚未作为 manifest artifact 登记版本、哈希、派生链、状态和公开范围。
7. **P2，页面规范缺口未解除**：5 个既有主题页缺完整 frontmatter；本轮不做无关格式修复。

## Lint 结果

- 来源治理字段：19/19 条完整；本地主文件与登记工件共检查 22 个，21 个匹配，`src-seed-knowledge` 1 个哈希不匹配；6 个远程来源缺快照哈希。
- 派生文件哈希未变：目录 `02018c5b...6e05`；药典核验 `3a7ac674...2cfef`；85 张卡 `1459ec00...f8b`。这些仅是审计证据，不等于来源登记或批准。
- 运行时卡：85/85 标为 `approved`，0/85 有 `reviewed_by`；本轮未运行同步。
- 数据库候选：生产 0、e2e 0；测试库 9 条 `status=1`。
- JSON：manifest、目录、核验、卡片和四城运行时文件全部可解析。
- 测试：价值门禁、目录结构、NPC 受控输出、药膳投稿、食药审核权限及公共知识卡共 14 passed；仅第三方 `crypt` 与现有 `datetime.utcnow()` 弃用警告。
- Markdown：写入后 26 个文件，0 断链；8 个主题页 0 孤儿；5 个既有主题页缺 frontmatter。
- Git：写入前后 `git diff --check` 均通过；工作区已有多项未提交改动，本轮仅新增本报告并更新日志与索引入口。

## 待审核人清单

- **管理员/后端负责人（P0）**：人工审核完成前隔离 85 张卡的 `status=2` 同步、NPC 与公共 API/静态页发布链。
- **知识运营（P0/P1）**：为 6 条远程来源保存不可变快照与 SHA-256；登记 3 个派生文件及完整派生链；处理 `src-seed-knowledge` 版本和哈希漂移。
- **知识运营/药典审核人（P0/P1）**：逐条复核 85 个名称命中与 21 个待审项，补齐别名、形态、基原、药用/可食部位和版次证据。
- **食品安全负责人（P1）**：核对食品使用边界、限量、鲜干折算、适用人群与现行法规。
- **老中医（P0/P1）**：确认卡片未从药典功能主治、炮制或用量推导个人食疗和治疗建议。
- **管理员/版权负责人（P0）**：继续处理英文卡和带水印资源的公开暴露并保留隔离记录。
- **城市内容运营/后端负责人（P0/P1）**：处理三城体质判断文案与 `town_scene_contents.py` 默认批准状态。
