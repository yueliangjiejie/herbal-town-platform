---
knowledge_id: review-nightly-2026-09-12
kind: review
status: pending_review
version: 1
source_ids: [src-seed-knowledge, pending_raw_snapshot_nhc_food_medicinal_catalog_2021]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-09-12
next_review_at: 2026-09-13
---

# 2026-09-12 夜间知识库审查

## 范围与增量

实际执行于 2026-09-12 23:02 CST。调度记录上次运行是 9 月 11 日，但未发现对应落盘报告；以最近可核验的 2026-09-10 07:30 CST 记录为基线，inbox（17 文件）、raw（1）、生产 data（9）、services（16）、四城目录（13）和 catalog（3）无晚于基线的非缓存文件。上轮 15 个转换稿/派生候选逐项 SHA-256 比对全部相同。原始 PDF 快照仍未补入，不重复登记或生成候选。未登记的 15 个服务实现、1 个 README 和 1 个空卡派生快照均为既有项；空卡及 catalog 派生登记缺口继续待审。扫描只按 mtime 检查未登记项增量；已登记文件及 15 个候选另做 SHA-256 对比。

## 结构化条目与价值依据

新增知识页、KnowledgeItem、图谱候选、NPC 摘要均为 0。目录管理候选具有可复用审核方法、培训价值，但原件、页码、版权和正式登记缺口仍在；沿用 [上轮登记备忘](2026-09-07-nightly-knowledge-review.md) 的临时 source_id、15 个指纹、D 级、pending_review/internal_audit_only，不继承未经核验的官方证据等级。既有候选已覆盖同一主题，不重复编译。

## 仅记日志条目

- 新增 1 条生产待审 NPC 成果：仅状态审计价值，不结构化；未读取正文或个人字段。
- 未变化的 15 个候选输入：有潜在价值但证据门禁未满足，暂不结构化。
- README、服务实现与空卡快照：无新增知识主张，不结构化。

## 成果候选

只读 SQLite，先检查表结构，再聚合 status。生产 nihaisha_tcm.db 为 9 条 status=1（上轮 8）；测试库为 10 条 status=1，e2e 0。无 status=2，不生成 inbox/generated 草稿，不读取原始问题、成果正文或用户健康资料。后续获批候选仍须保留来源 ID、知识版本和脱敏摘要，作为下一轮待复核输入。

## 来源与冲突缺口

- 19 条 manifest 来源、22 个本地文件/工件：21 个哈希匹配；src-seed-knowledge 的 seed.py 实际 SHA-256 为 d3c24395a8a2f62f03f26052c7e609891a4031b895bbf8f3c1cbf1471a398a7e，仍与登记不符。未覆盖旧基线。
- 6 条远程来源缺不可变快照及 SHA-256：生姜南沙来源、2002/2019/2023/2024 食药公告、药典官网。来源真实性和现行有效性本轮未联网复核。
- 食药卡 schema 2.0、awaiting_human_review、cards=0；人工快照 reviews=0、approved_count=0。空卡不表示 106 条均已审核或驳回；目录/核验/卡片派生链仍待登记。
- 静态确认 town.py:536 仍有公开英文卡端点；其来源待审状态与公开范围冲突尚无解除证据。
- 防城港、桂林、玉林 JSON:1306 仍含按症状判断体质并推荐调理文案；town_scene_contents.py:56 仍默认 status=2。疗效、诊断边界和默认批准风险交人工处理。
- 四城预览工件仍在 public；ai-town/src 未检出 previews/ 引用。历史水印风险沿用待审，本轮未重新视觉核验或测试线上可达性。
- 城市地标、广告、地图版权、节气策划字段的登记文件哈希无变化；缺口继续待事实/版权审核，不据此认定事实正确或无广告风险。

## Lint 与验证

- 17 个定向知识/城市/catalog/manifest JSON 可解析。
- 写入前 33 个 wiki Markdown 无断链，8 个主题页均入索引；5 个既有主题缺 frontmatter：南宁、节气、知识图谱、经方与药材、二十八脉。
- 22 份历史审查的 next_review_at 早于本轮日期；保留历史，不自动续期或批准。主题页未检出已到期字段，但缺字段页不代表有效期合格。
- 未发现新增重复输入；已知版本冲突与来源缺口如上。未扫描候选正文，故不将健康资料未读取误称为全库隐私检查通过。
- 执行 value_gate、food_medicinal_catalog、npc_guard、food_memory_review、food_medicinal_reviews、public_knowledge_cards、public_tcm_cards、api 测试：63 passed，81 条弃用警告，11.32 秒。覆盖本地价值门禁、NPC scope/健康隔离、投稿与审核权限及公共接口；不代表线上生效。

## 待审核人

1. 知识运营：补原始 PDF/页码/版权及正式登记，处理 6 个远程快照、seed 漂移和派生链版本。
2. 运营/隐私审核人：审核 9 条生产待审成果；通过后再提供脱敏摘要与来源链。
3. 专业审核人：逐条复核 106 条食药材料与三城医疗化文案；候选包测试负责人补独立压力测试，候选 Skill 暂不安装。
4. 管理员/版权与后端负责人：确认英文卡公开门禁、public 水印资产隔离和默认 status=2 的修订方案。生产修改另行人工确认。
5. 知识运营：处理 5 页 frontmatter 和历史未闭合审核项。

## 交付边界

本次只新增本报告、更新 index、追加 log 及自动化运行记忆。未改原始信源、manifest、生产代码/数据库；未执行同步、批准、发布、push 或 PR。未变更前端，未执行构建或发布回滚演练。整体 pending_review。

最终写入验证：34 个 wiki Markdown 无断链；git diff --check 通过。
