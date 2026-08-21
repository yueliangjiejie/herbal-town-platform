# 知识库迭代日志

## [2026-08-21] compile | 英文 TCM 科普卡（已审核知识卡文化改编） | tcm-cards-en

- changed: 新增 TCM_CARDS_EN 英文科普卡白名单（5 张，base_id 指回 APPROVED_KNOWLEDGE 继承证据链）；公开端点 /api/town/public/tcm-cards；静态页 /tcm/ 与 /tcm/<slug>/（含 hub、Markdown 协商与 sitemap 收录）
- evidence: C（已审核中文卡的英文文化科普改编，无新增医疗主张、无剂量与疗效表述）
- review: 运营已确认改编范围（5 张已审核卡）与文化科普口吻；英文全文待运营通读
- conflicts: none
- next: 运营通读 /tcm/ 页面文案；如有调整修改 TCM_CARDS_EN 后重新构建发布；观察 GSC 收录情况

## [2026-08-21] health_check | 夜间知识库迭代 | nightly-2026-08-21

- changed: 无新增或变更信源；12 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮只作增量与健康检查，不将项目 README、service 实现或测试数据当作知识证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 3 条均为 `status=1`，未摄取
- conflicts: 带水印公共预览、疗效与体质判断文案、默认 `status=2`、城市事实/图片权利、节气策划字段、NPC 来源字段语义及页面 frontmatter 缺口未解除
- unstructured: 收件箱说明、14 个既有 README/service 文件、未变更运行时内容和测试库待审候选不结构化；原因是没有新信源、已通过成果或独立再加工价值
- verification: 见 [reviews/2026-08-21-nightly-knowledge-review.md](reviews/2026-08-21-nightly-knowledge-review.md)
- next: 管理员/版权负责人先处理 P0 暴露；老中医、后端、城市运营和知识运营按报告清单复核

## [2026-08-16 23:00] health_check | 夜间知识库迭代 | nightly-2026-08-16-2300

- changed: 相对 12:08 CST 基线无新增或变更信源；12 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮仅作增量和健康检查，不将缓存、运行时文案或数据库状态当作新知识证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 16 条 `status=1` 候选未摄取
- conflicts: 带水印公共预览、三城疗效表述、默认 `status=2`、城市事实、节气策划字段和 `source_ids` 契约问题均未解除
- unstructured: 时间较新的文件仅为 Python 字节码缓存，不是知识信源；既有运行时内容无变更，不重复建页
- verification: 见 [reviews/2026-08-16-2300-nightly-knowledge-review.md](reviews/2026-08-16-2300-nightly-knowledge-review.md)
- next: 管理员/版权负责人先隔离带水印预览；老中医、城市运营、后端和知识运营按报告清单复核

## [2026-08-16] health_check | 夜间知识库迭代 | nightly-2026-08-16

- changed: 无新增收件箱或原始资料；四城新增 4 个 WebP 预览派生工件，已登记至既有 `src-ai-town-runtime-*` 来源；无新增结构化知识条目
- evidence: D；预览图仅作为内部审查资产，不作为城市事实、药膳疗效或授权证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 16 条 `status=1` 候选未摄取
- conflicts: 四城 WebP 均有可见 AI 生成水印且被公共前端引用；既有三城疗效表述、默认 `status=2`、城市事实、节气策划字段和来源字段契约问题未解除
- unstructured: `food_memory_review.py` 是产品安全实现，不是知识信源；WebP 不含独立新主张，不创建低价值知识页
- verification: 见 [reviews/2026-08-16-nightly-knowledge-review.md](reviews/2026-08-16-nightly-knowledge-review.md)
- next: 管理员/版权负责人优先隔离带水印公共预览并核验授权；老中医、城市运营和后端负责人按报告清单复核

## [2026-08-14] health_check | 夜间知识库迭代 | nightly-2026-08-14

- changed: 无新增或变更知识信源；12 条 manifest 主文件及实际登记的 5 个 PNG 工件哈希均与基线一致；仅新增本轮审查报告并更新最新审查入口
- evidence: A/C/D；`npc_guard.py` 新增成果编排属于实现代码，不作为知识证据或新来源
- review: pending_review；生产 `knowledge_output_candidates` 为 0 条；测试库 14 条候选均为 `status=1`，不摄取
- conflicts: 既有疗效表述、默认 `status=2`、城市事实来源、PNG 授权/水印及页面证据缺口未解除；新增 `source_ids` 与 `knowledge_ids` 字段语义待后端核对
- unstructured: 收件箱说明、未变更生产资料、NPC 成果编排代码和测试库待审核候选不结构化；原因是没有新信源或已通过成果，代码与测试数据也不构成知识事实
- correction: 2026-08-13 报告中的“6 个 PNG 工件”为计数笔误；manifest 实际登记 5 个 PNG 文件，本次按实数核验，不改写历史记录
- verification: 见 [reviews/2026-08-14-nightly-knowledge-review.md](reviews/2026-08-14-nightly-knowledge-review.md)
- next: 老中医复核疗效表述；管理员确认公开暴露和地图权利；城市运营补充官方来源；后端核对成果来源字段契约

## [2026-08-13] health_check | 夜间知识库迭代 | nightly-2026-08-13

- changed: 无新增或变更信源；12 条 manifest 来源及 6 个 PNG 工件哈希均与 2026-08-12 基线一致；仅新增本轮审查报告并更新最新审查入口
- evidence: A/C/D；本轮为增量与健康检查，不新增知识主张，不将运行时文案或数据库状态当作审核证据
- review: pending_review；`knowledge_output_candidates` 表为空，无已通过 NPC 成果候选
- conflicts: 既有三城疗效表述、`town_scene_contents.py` 默认 `status=2`、城市事实来源和 PNG 授权/水印缺口均未解除
- unstructured: 收件箱目录说明、未变更的生产数据与 service 代码不结构化，原因是没有新增信源、候选成果或新的再加工价值
- verification: 见 [reviews/2026-08-13-nightly-knowledge-review.md](reviews/2026-08-13-nightly-knowledge-review.md)
- next: 老中医复核疗效表述；管理员确认公开暴露和地图权利；城市运营补充官方一手来源

## [2026-08-12] health_check | 夜间知识库迭代 | nightly-2026-08-12

- changed: 为既有 8 个来源补齐版本、SHA-256 和获取日期；登记四城 `ai-town` 运行时 JSON/PNG 内容包；更新 `city-guangxi-four-cities` 至 v2
- evidence: C/D；本轮为项目内部资料和运行时内容审计，不将项目文案当作原始医疗或城市事实证据
- review: pending_review；无新收件箱资料，无已通过 NPC 成果候选
- conflicts: 公开运行时内容含未审核疗效表述；`town_scene_contents.py` 默认 `status=2` 与来源 `pending_review` 冲突；PNG 授权/水印待审
- unstructured: 收件箱 README、generated README 和通用 service 代码不结构化，原因是没有新知识信源或明确再加工价值
- verification: 见 [reviews/2026-08-12-nightly-knowledge-review.md](reviews/2026-08-12-nightly-knowledge-review.md)
- next: 老中医复核疗效表述；管理员确认公开暴露和地图权利；城市运营补充官方一手来源

## [2026-08-12] policy | 结构化价值准入门禁

- changed: 将“重要概念、可复用方法、典型案例、常用工具、未来再加工价值”写入 AGENTS.md、knowledge/README.md 和 `knowledge/scripts/value_gate.py`
- decision: 满足至少一项才进入 wiki/数据库/图谱/NPC；否则只记本日志，不生成低价值笔记
- verification: `PYTHONPATH=knowledge/scripts clinic/backend/.venv/bin/pytest -q knowledge/scripts/test_value_gate.py` → 2 passed
- next: 夜间 Agent 报告中区分结构化条目和仅记日志条目

## [2026-08-12] implement | NPC 知识成果闭环

- changed: `knowledge_output_candidates`、受控成果编排、NPC 学习成果接口、审核任务接入、OpenAPI 契约和前端展示
- evidence: 仅接受 `KnowledgeItem.status == 2` 或内置已审核卡片；成果保留 source_ids、版本和安全声明
- review: 生成成果默认 `draft`，提交后 `pending_review`；不自动进入公开 NPC、图谱或 KnowledgeItem
- safety: 不保存原始提问或健康资料；无证据返回无成果；急症/孕期/儿童/过敏/处方请求继续走安全分流
- next: 运营审核已通过成果，夜间任务将脱敏摘要写入 `knowledge/inbox/generated/`，再按来源/冲突/安全门禁编译

## [2026-08-12] bootstrap | 建立项目知识库工作区

- changed: 建立 `knowledge/inbox`、`knowledge/raw`、`knowledge/manifests`、`knowledge/wiki`
- indexed: graph catalog、2026 节气、南宁药膳采集点、广西四城城市资产、种子知识
- review: pending_review；2026 节气日期的官方 UTC+8 基线已登记
- conflicts: 种子知识和城市地标仍需补充原文/官方来源；地图资源版权与水印状态分开治理
- next: 逐条补齐药膳和地标来源，建立数据库 KnowledgeItem 与 wiki 页面的版本映射
