---
knowledge_id: review-nightly-2026-08-12
kind: review
status: pending_review
version: 1
source_ids: [src-graph-catalog, src-solar-terms-2026, src-town-scene-catalog, src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-seed-knowledge, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-12
next_review_at: 2026-08-13
---

# 2026-08-12 夜间知识库迭代审查

## 处理范围

- 扫描 `knowledge/inbox/`、`knowledge/inbox/generated/`、`clinic/backend/app/data/`、`clinic/backend/app/services/` 和 `ai-town/public/canvas-town/cities/`。
- 查询 `clinic/backend/nihaisha_tcm.db` 的 `knowledge_output_candidates`：表内无候选，因此本轮没有已通过 NPC 成果可转为下一轮草稿。
- 未修改原始信源、生产代码、数据库状态或公开发布状态。

## 结构化条目

| 条目 | 处理 | 价值判定 | 状态 |
|---|---|---|---|
| 四城运行时内容包 | 新增 4 个 `source_id`，登记 JSON/PNG 哈希和内部审查范围 | 典型安全/版权冲突，可复用于发布决策 | pending_review |
| 广西四城资产页 v2 | 增加 frontmatter、运行时来源和三类审查主张 | 典型案例与决策依据 | pending_review |
| 既有 8 个来源 | 补齐版本、SHA-256 和获取日期 | 常用溯源工具字段 | 保持原状态 |

## 仅记日志条目

| 扫描项 | 结论 | 不结构化原因 |
|---|---|---|
| `knowledge/inbox/README.md` | 无新资料 | 目录说明，不是新知识信源 |
| `knowledge/inbox/generated/README.md` | 无新成果文件 | 目录说明，不是 NPC 学习成果 |
| 通用 service 文件 | 未新建知识页 | 代码实现不等于知识证据；本轮无明确写作/培训/决策复用需求 |

## 冲突与缺口

1. **P0，安全与未审核暴露**：防城港、桂林、玉林公开运行时 JSON 含具体疗效性药膳表述，但没有逐条 `source_id`、证据等级或老中医审核。待老中医和内容运营复核；确认前建议从公开 NPC 内容中隔离。
2. **P0，发布状态冲突**：`town_scene_contents.py` 生成的城市/药膳内容默认 `status=2`，而对应来源 `src-town-scene-catalog` 仍是 `pending_review`。这是生产代码修改候选，本轮仅记录，待管理员确认。
3. **P1，城市事实**：四城规范化资产多依赖百度百科或概括文案，尚缺官方文旅/地方政府一手来源。待城市内容运营复核。
4. **P1，地图权利/水印**：四城 PNG 只完成二进制哈希登记，未见授权凭证、人工水印审查和无水印生产签收。待管理员/版权负责人复核。
5. **P1，节气编辑字段**：日期基线已登记为 A，但 `food_theme` 与 `herb_focus` 仍是项目策划内容，不得借用香港天文台权威。待老中医/内容运营复核。
6. **P2，页面规范**：除本轮修订的四城页外，既有城市、概念与实体页尚未全部具备 YAML frontmatter 和逐主张来源位置；不应批量自动补猜。待知识运营按来源逐页编译。

## Lint 结果

- JSON 语法：通过（来源清单、图谱、节气、四城规范化 JSON 与四城运行时 JSON）。
- 来源哈希：12 条 manifest 记录均有版本、SHA-256、获取日期、权利状态、证据等级和公开范围；文件哈希匹配。
- 价值门禁测试：通过。
- 链接：Markdown 相对链接检查通过，未发现断链。
- 孤儿页：本报告已加入 `index.md`；其余现有主题页均在索引中。
- 冲突/过期：发现上述 2 个 P0、3 个 P1 和 1 个 P2；无 `next_review_at` 早于本轮日期的规范化页可供判定。

## 待审核人清单

- 老中医：四城疗效性药膳表述、节气食养/药材字段。
- 城市内容运营：地标事实、地方饮食习惯与官方来源。
- 管理员/版权负责人：PNG 授权、水印、公开目录暴露和发布状态冲突。
- 知识运营：既有 wiki 的 frontmatter、原文位置和主张级证据。
