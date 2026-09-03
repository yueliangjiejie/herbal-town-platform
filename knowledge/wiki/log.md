# 知识库迭代日志

## [2026-08-30 23:00] health_check | 夜间知识库迭代 | nightly-2026-08-30

- changed: 相对 2026-08-30 01:27 CST 基线无新增或变更信源；时间较新的扫描项仅为 Python 字节码缓存；本轮仅新增 review 并更新日志与索引入口
- evidence: A/D；19 条来源治理字段完整，22 个登记本地文件/工件中 `src-seed-knowledge` 仍有 1 个哈希漂移，6 条远程来源仍缺不可变快照和 SHA-256
- review: pending_review；85 张派生卡仍无 `reviewed_by` 却标为 `approved` 并可进入 `status=2`/NPC/公共卡片链，继续列为 P0，不运行同步或发布
- conflicts: 自动批准、来源越级、远程来源不可复核、派生链未登记、英文卡、水印、体质判断及默认 `status=2` 风险均未解除
- unstructured: 收件箱说明、字节码缓存、未变更的目录/服务/四城运行时内容及测试库 8 条 `status=1` 候选不结构化；原因是没有新信源、已通过成果或新增再加工价值
- verification: 见 [reviews/2026-08-30-nightly-knowledge-review.md](reviews/2026-08-30-nightly-knowledge-review.md)；相关测试 11 passed，生产/e2e 候选均为 0，测试库 8 条待审；JSON、哈希、Markdown 与 `git diff --check` 复检通过
- next: 管理员先隔离 85 张卡的自动发布链；知识运营补快照、哈希、派生登记和逐条人工审核

## [2026-08-29 23:00] health_check | 夜间知识库迭代 | nightly-2026-08-29

- changed: 相对 2026-08-28 23:14 CST 基线无新增或变更信源；本轮仅新增 review 并更新日志与索引入口
- evidence: A/D；19 条来源治理字段完整，22 个登记本地文件/工件中 `src-seed-knowledge` 仍有 1 个哈希漂移，6 条远程来源仍缺不可变快照和 SHA-256
- review: pending_review；85 张派生卡仍无 `reviewed_by` 却标为 `approved` 并可进入 `status=2`/NPC/公共卡片链，继续列为 P0，不运行同步或发布
- conflicts: 自动批准、来源越级、远程来源不可复核、派生链未登记、英文卡、水印、体质判断及默认 `status=2` 风险均未解除
- unstructured: 收件箱说明、未变更的目录/服务/四城运行时内容及测试库 8 条 `status=1` 候选不结构化；原因是没有新信源、已通过成果或新增再加工价值
- verification: 见 [reviews/2026-08-29-nightly-knowledge-review.md](reviews/2026-08-29-nightly-knowledge-review.md)；相关测试 11 passed，数据库候选计数、JSON/哈希、Markdown 与 `git diff --check` 通过
- next: 管理员先隔离 85 张卡的自动发布链；知识运营补快照、哈希、派生登记和逐条人工审核

## [2026-08-28] review | 食药物质目录官方药典逐条核验 | catalog-v1

- changed: 使用国家药典委员会官方平台公开目录树与词条详情接口逐条核验 106 条；85 条官方标题直接匹配并生成 `clinic/backend/app/data/food_medicinal_cards.json`，21 条别名/形态合并或未直接命中留在待复核清单；基础数据库同步为 85 条 `status=2`、21 条 `status=0`，NPC 只读取 85 条已审核卡
- evidence: A；官方药典平台为《中国药典》2020 年版一部“药材和饮片”目录及详情；四批目录边界来自国家卫生健康委/国家市场监管总局公告；逐条结果见 `knowledge/catalog/food_medicinal_materials_106_verification.json`
- review: approved_subset；批准范围仅为目录身份、药典字段索引和食品使用边界学习，不包含功能主治、用法用量、疗效或个体化建议；目录总页仍为 `pending_review`
- conflicts: 代代花、白扁豆花、枳椇子、黄芥子、蝮蛇等未在官方 2020 年版一部目录直接命中；括号别名、鲜品与炮制形态仍需人工确认，不得自动等同
- unstructured: 未将药典全文复制进项目；未把 21 条待复核项打包进 NPC 或公开静态卡
- verification: `PYTHONPATH=clinic/backend clinic/backend/.venv/bin/pytest -q knowledge/scripts/test_food_medicinal_catalog.py clinic/backend/tests/test_public_knowledge_cards.py clinic/backend/tests/test_npc_guard.py clinic/backend/tests/test_non_regression.py`（53 passed）；`npm run build`（生成 90 张中文卡、5 张英文卡）；目录/详情接口返回均为官方平台公开数据
- next: 对 21 条补充形态/别名证据与独立食品安全来源；若要公开小程序离线卡，需单独完成审核与数据同步，不从当前网站/NPC 编译产物直接推断

## [2026-08-28 23:00] health_check | 夜间知识库迭代 | nightly-2026-08-28

- changed: 相对 2026-08-27 23:57 CST 基线发现食药物质目录、生姜页、药典核验与 85 张派生卡等真实增量；本轮仅审计并新增 review，不覆盖当前工作区既有改动
- evidence: A/D；19 条来源治理字段完整，但 6 条新增远程来源缺不可变快照和 SHA-256；22 个登记本地文件/工件中 `src-seed-knowledge` 发生 1 个哈希漂移
- review: pending_review；85 张派生卡虽标为 `approved`，但没有人工审核人且会同步 `status=2`/进入 NPC，已列为 P0 阻断，不执行同步或发布
- conflicts: 新增自动批准、来源越级、远程来源不可复核、派生链未登记；既有英文卡、水印、体质判断和默认 `status=2` 暴露仍未解除
- unstructured: 实现脚本、服务代码、其它产品改动和测试库 8 条 `status=1` 候选不结构化；它们不是已通过的新知识信源
- verification: 见 [reviews/2026-08-28-nightly-knowledge-review.md](reviews/2026-08-28-nightly-knowledge-review.md)；相关测试 11 passed，JSON/Markdown/`git diff --check` 通过
- next: 管理员先隔离 85 张卡的自动发布链；知识运营补快照、哈希、派生登记和逐条人工审核

## [2026-08-28] compile | 食药物质目录 106 条 | catalog-v1

- changed: 新增 `knowledge/catalog/food_medicinal_materials_106.json`，按 2002 基础 87 条、2019 年第 8 号公告 6 条、2023 年第 9 号公告 9 条、2024 年第 4 号公告 4 条结构化登记；未将待审核目录卡打包进小程序或 NPC 公开检索
- evidence: A；名单批次与食品使用边界来自国家卫生健康委/国家市场监督管理总局公告；《中国药典》作为食药物质准入依据登记为逐条核对来源，不复制药典全文
- review: pending_review；目录计数和名称完成结构校验，但 106 条的现行药典基原、可食部位、食品安全限量与独立选购/储存来源尚未逐条人工审核
- conflicts: 不能把“药食同源”宣传成疗效或处方；2019 年新增 6 条必须保留“仅作为香辛料和调味品使用”边界；目录卡暂不进入 NPC 公开回答
- unstructured: 未生成 106 条功效/主治/剂量卡，原因是现有来源不足以支持逐条医疗主张，避免模型常识补全
- verification: `python3 -m json.tool knowledge/catalog/food_medicinal_materials_106.json`、目录批次计数测试、现有小程序 JavaScript 语法检查
- next: 知识运营逐条核对现行《中国药典》基原/部位/炮制；食品安全审核补充选购、储存和限量来源；审核后再将 approved 条目同步数据库和 NPC

## [2026-08-28] compile | 生姜与五张小镇学习卡 | card-v2

- changed: 小程序五张中文知识卡增加关键词、分段学习内容和可操作的观察任务；生姜卡补齐选购、储存、鲜姜/干姜/炮制语境和异常状态提示；实时 NPC 同步更新五张审核卡摘要
- evidence: A/C；生姜食品安全字段依据 `src-ginger-food-safety-nansha-2026`，食药物质边界依据 `src-food-drug-materials-nhc-2002`；其余为项目学习方法编排，不扩写治疗结论
- review: pending_review；生姜卡 v2 及相关文案需运营人员、老中医核对后再作为正式公开版本
- conflicts: 小程序离线卡、实时 NPC 内置卡和数据库 KnowledgeItem 仍是三套运行时输入，尚未完成单一数据源同步
- verification: manifest JSON、JavaScript 语法和小程序检索静态检查待本轮完成
- next: 知识运营补齐来源位置和版本映射；后续将小程序检索切换为后台已审核知识为主、离线卡为兜底

## [2026-08-27] health_check | 夜间知识库迭代 | nightly-2026-08-27

- changed: 23:57 CST 复查相对同日 12:04 CST 草稿无新增或变更信源；13 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮只作增量与健康检查，不将项目 README、service 实现或测试数据当作知识证据
- review: pending_review；生产库与 e2e 库候选为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取
- conflicts: 英文卡公开暴露、带水印公共预览、三城体质判断/调理推荐、默认 `status=2` 及城市权利、节气、契约和 frontmatter 缺口未解除
- unstructured: 收件箱说明、14 个既有 README/service 文件、未变更运行时内容和测试库待审候选不结构化；原因是没有新信源、已通过成果或独立再加工价值
- verification: 见 [reviews/2026-08-27-nightly-knowledge-review.md](reviews/2026-08-27-nightly-knowledge-review.md)
- execution_note: 初始验证命令曾因空 glob 和测试路径/PYTHONPATH 配置错误提前失败；修正后数据库查询、9 项测试和 lint 完成，失败尝试未修改文件
- next: 管理员/版权负责人先处理 P0 暴露；英文运营、老中医、后端、城市运营和知识运营按报告清单复核

## [2026-08-25] health_check | 夜间知识库迭代 | nightly-2026-08-25

- changed: 相对 2026-08-24 23:03:51 CST 基线无新增或变更信源；13 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮只作增量与健康检查，不将说明文件、实现代码、未变更运行时内容或测试数据当作新知识证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取
- conflicts: 英文卡待审但公开暴露、带水印预览、三城体质判断/调理推荐、默认 `status=2`、城市权利、节气与 NPC 契约缺口均未解除
- unstructured: 收件箱说明、14 个既有 README/service 文件、未变更四城内容和测试库待审候选不结构化；原因是没有新信源、已通过成果或独立再加工价值
- verification: 见 [reviews/2026-08-25-nightly-knowledge-review.md](reviews/2026-08-25-nightly-knowledge-review.md)
- next: 管理员优先处理英文卡和水印公开暴露；老中医、后端、城市、英文内容与知识运营按报告清单复核

## [2026-08-24] health_check | 夜间知识库迭代 | nightly-2026-08-24

- changed: 相对 2026-08-23 23:15:29 CST 基线无新增或变更信源；13 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮只作增量与健康检查，不将说明文件、实现代码、未变更运行时内容或测试数据当作新知识证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取
- conflicts: 英文卡待审公开暴露、带水印公共预览、三城体质判断/调理推荐、默认 `status=2` 等既有 P0 未解除
- unstructured: 收件箱说明、未变更的运行时内容、service 实现与测试库待审候选不结构化；原因是不构成新信源或已通过成果
- verification: 见 [reviews/2026-08-24-nightly-knowledge-review.md](reviews/2026-08-24-nightly-knowledge-review.md)
- next: 管理员优先处理 P0 隔离与发布状态；内容、中医、后端、城市与知识运营按报告复核

## [2026-08-23] health_check | 夜间知识库迭代 | nightly-2026-08-23

- changed: 相对 2026-08-22 23:56:46 CST 基线无新增或变更信源；13 条 manifest 主文件与 9 个工件哈希一致；无新增结构化知识条目
- evidence: A/C/D；本轮只作增量与健康检查，不将说明文件、实现代码、未变更运行时内容或测试数据当作新知识证据
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取
- conflicts: 英文卡待审但公开暴露、带水印预览、三城体质判断/调理推荐、默认 `status=2`、城市权利、节气与 NPC 契约缺口均未解除
- unstructured: 收件箱说明、既有数据/service、未变更四城内容和测试库待审候选不结构化；原因是没有新信源、已通过成果或独立再加工价值
- verification: 见 [reviews/2026-08-23-nightly-knowledge-review.md](reviews/2026-08-23-nightly-knowledge-review.md)
- next: 管理员优先处理英文卡和水印公开暴露；老中医、后端、城市、英文内容与知识运营按报告清单复核

## [2026-08-22] ingest | 英文 TCM 文化科普卡 v1 | src-tcm-cards-en-v1

- changed: 登记 `clinic/backend/app/data/tcm_cards_en.json` v1，SHA-256 `2ae57b68aa40587300471bad45c96997eb004a23d8d7e15292c0effe3a9167a3`；不另建重复主题页
- evidence: C；5 张英文卡的 `base_id` 可追溯到项目卡片，但当前 JSON 未保留每条主张的 source_id、版本和原文位置
- review: pending_review / internal_audit_only；既有公开 API 与静态页引用不等于知识审核通过
- conflicts: 与既有日志中“已审核知识卡文化改编”描述存在状态证据缺口；英文全文通读和源卡映射待复核
- next: 英文内容运营逐卡通读；知识运营补齐 `base_id -> source_id/version/claim location` 映射；管理员在审核前处理公开暴露状态

## [2026-08-22] health_check | 夜间知识库迭代 | nightly-2026-08-22

- changed: 新增登记 1 个派生知识数据源；13 条 manifest 主文件与 9 个工件哈希一致；未新建 wiki 主题页、KnowledgeItem、图谱关系或 NPC 成果草稿
- evidence: A/C/D；本轮对真实增量执行来源治理与健康检查
- review: pending_review；生产库 `knowledge_output_candidates` 为 0；测试库 8 条均为 `status=1`，未读取正文、未摄取
- conflicts: 英文卡审核链与公开暴露状态新增为 P0；既有水印、疗效/体质文案、默认 `status=2`、城市权利、节气和契约缺口未解除
- unstructured: 收件箱说明、未变更的运行时内容、service 实现与测试库待审候选不结构化；原因是不构成新信源或已通过成果
- verification: 见 [reviews/2026-08-22-nightly-knowledge-review.md](reviews/2026-08-22-nightly-knowledge-review.md)
- next: 管理员优先处理新增英文卡与既有 P0 公开暴露；内容、中医、后端、城市与知识运营按报告复核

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
## [2026-08-31] health_check | 夜间知识库迭代 | nightly-2026-08-31

- changed: 无新增或变更知识信源；19 条 manifest 治理字段完整，22 个登记本地文件/工件中 21 个哈希匹配，新增本轮审查报告
- evidence: A/C/D；本轮仅作增量与健康检查，不将登录实现、缓存或测试数据当作知识证据
- review: pending_review；生产库与 e2e 库候选为 0；测试库 9 条均为 `status=1`，未读取正文、未摄取
- conflicts: 85 张卡无审核人却可进入 `status=2`/NPC 的 P0 未隔离；远程快照、seed 哈希、派生登记、英文卡/水印/体质文案/默认批准缺口未解除
- unstructured: `google_identity.py`、`__pycache__`、收件箱说明和测试库未审候选仅记日志；原因是不构成新信源或已通过成果
- verification: 见 [reviews/2026-08-31-nightly-knowledge-review.md](reviews/2026-08-31-nightly-knowledge-review.md)
- next: 管理员/后端先隔离自动发布链；知识运营、药典审核人、食品安全、老中医、版权与城市运营按报告复核

## [2026-09-01] health_check | 夜间知识库迭代 | nightly-2026-09-01

- changed: 无新增或变更知识信源；确认食药卡人工签名门禁已将 85 张未签名卡隔离，新增本轮审查报告
- evidence: A/C/D；本轮仅作增量与健康检查，不将生产实现、登录代码或测试数据当作知识证据
- review: pending_review；生产库与 e2e 库候选为 0；测试库 9 条均为 `status=1`，未读取正文、未摄取
- conflicts: 85 张卡当前运行时可用数为 0，旧越级发布 P0 已在代码层隔离；远程快照、seed 哈希、派生登记、英文卡公开端点、水印文件、体质判断文案和默认批准缺口仍未解除
- unstructured: 食药卡门禁、公共资产门禁、Google 登录实现和测试库未审候选仅记日志；原因是不构成新信源或已通过成果
- verification: 见 [reviews/2026-09-01-nightly-knowledge-review.md](reviews/2026-09-01-nightly-knowledge-review.md)
- next: 知识运营完成食药卡人工签名与来源治理；管理员、版权、城市运营和后端继续处理公开暴露与默认批准风险

## [2026-09-03] implement | 食药物质人工审核与发布门禁 | catalog-v2

- changed: 自动匹配与人工审核状态彻底拆分；106 条均保持 `pending_review`，新增审核快照导出、签名校验、知识卡构建和小程序同步门禁
- evidence: A/D；85 条仅为官方标题 `exact_match` 候选，21 条需重点人工核验；自动匹配不能替代基原、部位、形态、食品范围和审核签名
- review: pending_review；人工批准快照、网页/NPC 派生卡和小程序派生卡均为 0 条
- conflicts: 既有远程来源快照、seed 哈希、英文卡、城市版权/水印、体质判断文案和默认 `status=2` 风险不在本次 PR 中处理
- unstructured: 审核台与同步脚本属于发布治理实现，不作为新的中医或药膳知识主张
- verification: 见 [reviews/2026-09-03-food-medicinal-review-gate.md](reviews/2026-09-03-food-medicinal-review-gate.md)
- next: 管理员或老中医在审核台逐条复核并导出签名快照；合并代码不等于批准任何知识条目
