---
knowledge_id: review-nightly-2026-09-06
kind: review
status: pending_review
version: 1
source_ids: [src-ginger-food-safety-nansha-2026, src-food-drug-materials-nhc-2002, src-food-medicinal-materials-nhc-2019-6, src-food-medicinal-materials-nhc-2023-9, src-food-medicinal-materials-nhc-2024-4, src-chinese-pharmacopoeia-official-site]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-09-06
next_review_at: 2026-09-07
---

# 2026-09-06 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 与四城运行时目录。
- 相对 2026-09-05 23:05 CST 基线无新增或变更知识信源；收件箱、generated 与 raw 仍只有说明文件。
- `food_medicinal_cards.json` 继续为 schema 2.0、`awaiting_human_review`，包含 0 张卡；人工审核决定快照为 0 条，可注入 NPC 的食药卡为 0。
- manifest 仍为 19 条；版本、版权、证据等级、状态与公开范围字段具备，但 6 条远程来源缺 SHA-256。检查 22 个登记本地文件/工件，21 个哈希匹配；`src-seed-knowledge` 仍是已知哈希漂移。6 条远程来源仍缺不可变快照与 SHA-256。
- 生产库待审 NPC 成果由 4 条增至 5 条，全部为 `status=1`；e2e 库为 0；测试库为 10 条 `status=1`。没有 `status=2` 已通过成果，本轮未读取候选正文、未摄取、未生成草稿。
- 未运行食药目录同步，未修改 manifest、原始信源、生产代码、数据库或公开状态，未 push、未创建 PR。

## 结构化条目

- 本轮新增结构化条目：0。
- 价值判定：没有新增或变更信源，也没有已通过 NPC 成果。未通过候选的数量变化只有审计价值，不构成可复用知识。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 仍只有说明文件 | 不是新知识信源 |
| 食药卡空快照与人工签名门禁 | 实现层状态未变 | 不新增知识主张 |
| 生产库 5 条、测试库 10 条候选 | 均为 `status=1` | 未通过，不得进入知识编译 |

## 成果候选

- 生产库已通过 NPC 成果候选：0；e2e 库：0。
- 待审候选：生产库 5、测试库 10，均为 `status=1`；未读取正文或个人健康资料。新增的 1 条只记状态增量，不结构化。
- 新建 `knowledge/inbox/generated/` 草稿：0。

## 冲突与缺口

1. **已隔离，待人工审核**：旧 85 张未签名卡未进入当前编译产物。只有决定、审核人、审核时间与证据完整的卡才能重新编译；空快照不代表 106 条已审核或驳回。
2. **P0，来源不可复核未解除**：6 条远程来源只有 URL，没有不可变快照与 SHA-256。
3. **P0，登记信源哈希漂移未解除**：`src-seed-knowledge` 登记哈希与当前 `seed.py` 不一致，不得静默覆盖登记基线。
4. **P0/P1，既有公开内容风险未解除**：英文卡仍是 `pending_review/internal_audit_only` 却存在公开端点；防城港、桂林、玉林 JSON 仍有“根据症状判断体质并推荐调理方向”表述；`town_scene_contents.py` 仍默认写入 `status=2`。
5. **P1，水印与版权隔离不完整**：四城 WebP 未发现代码引用，但带水印文件仍位于 `public/`，可能被直接访问。
6. **P1，派生链登记缺口未解除**：目录 JSON、药典核验 JSON 和空卡片快照尚未完整登记新版本、哈希与派生关系。
7. **P2，页面规范缺口未解除**：5 个既有主题页缺完整 frontmatter；本轮不做无关格式修复。

## Lint 结果

- 来源治理字段：19 条具备版本、版权、证据等级、状态与公开范围；6 条远程来源缺 SHA-256，不得判为全部完整；22 个登记本地文件/工件中 21 个哈希匹配，`src-seed-knowledge` 1 个不匹配；6 个远程来源缺快照哈希。
- 派生文件 SHA-256：目录 `02018c5b…6e05`；药典核验 `3a7ac674…2cfef`；空审核卡片 `c617a9d2…fffc0`；人工决定空快照 `9141856b…e9a`。哈希只是审计证据，不等于登记、审核或发布。
- 食药卡：0 张、0 条人工审核决定、0 张可注入 NPC；本轮未运行同步。
- 数据库候选：生产库 5 条 `status=1`、e2e 0、测试库 10 条 `status=1`；无 `status=2`。
- JSON：manifest、目录、药典核验、卡片、人工决定与四城运行时文件全部可解析。
- 测试：价值门禁、目录结构、NPC 受控输出、药膳投稿、食药审核权限、公共知识卡和 API 共 61 passed；仅现有 `crypt` 与 `datetime.utcnow()` 弃用警告。
- Markdown：30 个文件 0 断链；8 个主题页 0 孤儿；5 个既有页缺 frontmatter。已声明 next_review_at 的主题页无过期项，缺字段页面无法完整判定。
- `git diff --check`：通过。

## 待审核人清单

- **知识运营/药典审核人（P0）**：逐条完成食药物质人工决定、签名、时间与证据复核；在此之前保持 0 张可发布卡。
- **知识运营（P0/P1）**：为 6 条远程来源保存不可变快照与 SHA-256；登记目录、核验、空卡片和人工决定快照的派生链；处理 `src-seed-knowledge` 版本和哈希漂移。
- **运营/隐私审核人（P1）**：只在不将原始问题或健康资料写入 wiki/NPC 记忆的前提下处理生产库 5 条待审 NPC 成果。
- **管理员/版权负责人（P0/P1）**：处理英文卡公开端点和 `public/` 内带水印 WebP，保留隔离或授权记录。
- **城市内容运营/后端负责人（P0/P1）**：移除或重写三城症状判断/调理推荐文案，并处理 `town_scene_contents.py` 默认批准状态。

## 验证范围与限制

- 本轮基于本地文件、登记哈希、修改时间及基线后的 Git 提交检查增量；扫描目录无晚于基线的非缓存文件，Git 无新增提交。线上部署与远程来源当前有效性未验证。
- 城市地标、商家宣传和节气资料哈希未变；既有事实、版权及节气策划字段审核缺口继续待审，不能将日期字段批准扩大到药膳主题。
- NPC scope、健康资料隔离与审核权限有本轮测试证据；无新知识主张或图谱关系，未自动创建关系候选。
- 既有过期审查记录作为历史保留；没有据此将主题页自动批准或续期。
- 静态检索首次引用不存在的 `clinic/backend/app/routers/public.py` 报路径错误；随后在真实 routers 目录检索并定位公开卡端点，未将首次失败视为验证通过。
- 本轮不涉及前端或发布变更，未执行前端构建、线上验证或回滚演练；报告保持 pending_review。
