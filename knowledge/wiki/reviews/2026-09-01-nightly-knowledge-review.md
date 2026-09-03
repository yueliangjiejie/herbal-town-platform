---
knowledge_id: review-nightly-2026-09-01
kind: review
status: pending_review
version: 1
source_ids: [src-ginger-food-safety-nansha-2026, src-food-drug-materials-nhc-2002, src-food-medicinal-materials-nhc-2019-6, src-food-medicinal-materials-nhc-2023-9, src-food-medicinal-materials-nhc-2024-4, src-chinese-pharmacopoeia-official-site]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-09-02
next_review_at: 2026-09-02
---

# 2026-09-01 23:00 夜间知识库迭代审查

## 处理范围与增量结论

- 已扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`knowledge/raw/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 与四城运行时目录。
- 相对 2026-08-31 23:07 CST 基线，无新增或变更知识信源；收件箱、generated 与 raw 仍只有说明文件。9 月 1 日提交涉及食药目录发布门禁、城市公共资产门禁和 Google 登录实现，属于生产实现与治理登记，不作为新增知识主张。
- manifest 仍为 19 条且治理字段完整。检查 22 个登记本地文件/工件，21 个哈希匹配；`src-seed-knowledge` 的 `seed.py` 仍是已知哈希漂移。6 条远程来源仍缺不可变快照和 SHA-256。
- 生产库与 e2e 库 `knowledge_output_candidates` 均为 0；测试库 9 条均为 `status=1`。未读取候选正文、未摄取、未生成草稿。
- 未运行食药目录同步，未修改数据库、原始信源、生产代码或公开状态，未 push、未创建 PR。

## 结构化条目

- 本轮新增结构化条目：0。
- 判定依据：没有真实新增或变更信源，也没有已通过 NPC 成果；实现代码、治理提交和未审测试候选不构成需要单独编译的知识内容。

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| 收件箱、generated、raw | 仍只有说明文件 | 不是新知识信源 |
| 食药卡人工签名门禁与公共资产门禁 | 产品安全实现 | 有治理价值，但不新增知识主张，不另建知识页 |
| Google 登录实现 | 身份认证实现 | 无知识主张或再加工价值 |
| 测试库 9 条候选 | 均为 `status=1` | 非生产且未通过，不得进入知识编译 |

## 成果候选

- 生产库已通过 NPC 成果候选：0；e2e 库候选：0。
- 测试库待审候选：9；均为 `status=1`，未读取正文或个人健康资料。
- 新建 `knowledge/inbox/generated/` 草稿：0。

## 冲突与缺口

1. **已隔离，待人工复核**：85 张食药物质卡仍标为 `approved` 且 0 张有 `reviewed_by`，但当前服务同时要求 `status=approved`、`reviewed_by` 和 `reviewed_at`；实测运行时可用卡与 NPC 注入数均为 0。同步还会将数据库中同名未签名卡降为 `status=0`。代码层越级发布 P0 已隔离，但卡片状态命名和实际人工审核仍需治理，不得据此宣称 85 张已审核。
2. **P0，来源不可复核未解除**：6 条远程来源只有 URL，没有不可变快照与 SHA-256。
3. **P0，已登记信源哈希漂移未解除**：`src-seed-knowledge` 登记哈希为 `8524...b14e`，当前 `seed.py` 为 `cb01...6b20`；不得静默覆盖登记基线。
4. **P0/P1，既有公开内容风险未解除**：英文卡仍是 `pending_review/internal_audit_only` 却有公开端点；三城运行时 JSON 仍含“根据症状判断体质并推荐调理方向”的个体化表述；`town_scene_contents.py` 默认 `status=2` 仍存在。
5. **P1，水印与版权隔离不完整**：四城 WebP 已未发现代码引用，但带“AI生成”水印文件仍位于 `public/`，可能被直接访问；需版权负责人确认删除、迁移或正式授权方案。
6. **P1，派生链登记缺口未解除**：目录 JSON、药典核验 JSON、85 张卡 JSON 尚未作为 manifest artifact 登记版本、哈希、派生链、状态和公开范围。
7. **P2，页面规范缺口未解除**：5 个既有主题页缺完整 frontmatter；本轮不做无关格式修复。

## Lint 结果

- 来源治理字段：19/19 条完整；本地主文件与登记工件共检查 22 个，21 个匹配，`src-seed-knowledge` 1 个哈希不匹配；6 个远程来源缺快照哈希。
- 派生文件哈希未变：目录 `02018c5b...6e05`；药典核验 `3a7ac674...2cfef`；85 张卡 `1459ec00...f8b`。这些仅是审计证据，不等于来源登记或批准。
- 运行时卡：85/85 数据字段为 `approved`，0/85 有 `reviewed_by`，0/85 满足运行时人工签名门禁，NPC 注入数为 0；本轮未运行同步。
- 数据库候选：生产 0、e2e 0；测试库 9 条 `status=1`。
- JSON：manifest、目录、核验、卡片和四城运行时文件全部可解析。
- 测试：价值门禁、目录结构、NPC 受控输出、药膳投稿、食药审核权限、公共知识卡和 API 共 57 passed；仅第三方 `crypt` 与现有 `datetime.utcnow()` 弃用警告。
- Markdown：写入后 27 个文件，0 断链；8 个主题页 0 孤儿；5 个既有主题页缺 frontmatter。
- Git：`git diff --check` 通过；工作区已有用户未提交文件，本轮仅新增本报告并更新日志与索引入口。

## 待审核人清单

- **知识运营/药典审核人（P0）**：逐条完成 85 张卡人工签名审核，修正“字段 approved、实际未审核”的状态语义；未签名前保持运行时隔离。
- **知识运营（P0/P1）**：为 6 条远程来源保存不可变快照与 SHA-256；登记 3 个派生文件及完整派生链；处理 `src-seed-knowledge` 版本和哈希漂移。
- **食品安全负责人/老中医（P1）**：复核目录身份、可食部位、限量、鲜干折算、适用人群及不得推导个人治疗建议的边界。
- **管理员/版权负责人（P0/P1）**：处理英文卡公开端点和 `public/` 内带水印 WebP，保留隔离或授权记录。
- **城市内容运营/后端负责人（P0/P1）**：移除或重写三城症状判断/调理推荐文案，并处理 `town_scene_contents.py` 默认批准状态。
