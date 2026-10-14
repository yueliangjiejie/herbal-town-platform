# 知识库迭代日志

## [2026-09-23] memo | Jev 四层架构模式与快判断层应用备忘 | jev-architecture-memo

- changed: 无内容变更；登记外部工程实践文章《一万字 Jev 工程实践长文》（mp.weixin.qq.com/s/D1La4jMoVZ5Ip_RrVY1kPw）的架构模式与本项目的两条应用备忘，连同 Jev/Laya 同题实测数据一并归档
- evidence: C；文章四层 Agent 架构（慢思考/快判断/确定性/兜底）与本小镇现行分层一致（GLM 慢思考、规则确定性分流、医馆人工兜底，快判断层暂缺）；同题 20 题中文实测：GLM 5.3 Flash 95%、TokenDance bocha-jev-v1 (Jev) 65%、Laya multilingual 45%
- review: 现阶段不接入快判断层——文章选型标准为"每天几十万次高频调用、输出空间固定、错误可兜底"，本小镇当前量级（每小时几十次）未触发；错误方向分析显示 Jev 审核错误全部为保守方向（过判送审，无漏放），安全导向可接受
- conflicts: none
- memo-1 上下文剪枝: 将来 NPC 长期记忆系统（memory.ts）扩容时，历史清理采用 fast-jev-compaction 模式——拆为 keepCall/keepResult 两道窄判断，输出"原样保留/只留调用/整体删除"三态；约束：用户文本与助手文本不改写
- memo-2 量级触发器: 医馆问诊或内容审核量达到"每小时几百次"级别、GLM 成本或延迟可感时，重新评估引入快判断层（Jev/Laya 微调后复测，验证脚本留存 /tmp/jev-validate.py 与 /tmp/laya-validate.py，含 20 个中文场景用例）
- unstructured: 文章正文与两份验证脚本不作为知识证据入库；脚本随 /tmp 生命周期，必要时可由本条目中的用例描述重建
- next: 两条备忘的触发条件出现时，按对应模式实施并重新登记
- verification: Jev 实测经 TokenDance 网关 typesafe 协议（bocha-jev-v1，22ms 推理、已校准）；Laya 实测本地 mmBERT 权重（170 张量校验通过）；两套用例与评分口径完全一致

## [2026-09-22] decision | 小镇 NPC 对话转向纯游戏模式 | game-mode-pivot

- changed: 网页与实时小镇的 NPC 对话解除知识审核耦合——删除证据门禁、医疗关键词分流与审核话术；六位 NPC 改为中国神仙人设（本草仙翁李时珍、炉鼎仙匠、四时仙厨、聚仙楼掌柜、济世医仙、巡山灵官），自由演绎游戏对话
- evidence: C；产品决策由网站负责人确认，依据是 ai-town 原版游戏体验对照（审核耦合导致回答保守僵硬、丧失游戏乐趣）
- review: 边界收缩为角色提示词内一行——虚构游戏角色不提供现实医疗诊断或用药指导，健康问题以角色口吻引导至经方医馆或现实医生；知识卡、审核体系与 AGENTS.md 契约在网站学习面继续生效，仅与游戏对话解耦
- conflicts: 知识审核体系挂着的既有未决冲突（85 张派生卡、城市版权等）不受本决策影响；NPC 回复不再标注"已审核"属性，避免混淆游戏内容与审核知识
- unstructured: 本决策不产生新知识页
- next: 神仙像素造型素材制作；小程序 content.js 角色描述同步；观察游戏对话质量与模型配额消耗
- verification: 服务器侧 npc-chat 实测返回角色化自由对话（中秋食单、桂花银耳羹等），游戏体验达标

## [2026-09-22] implement | NPC 生成模型切换至智谱 GLM 5.3 Flash | llm-zhipu-migration

- changed: 生产 Convex 环境切换 LLM_PROVIDER=zhipu、ZHIPU_CHAT_MODEL=glm-5.3-flash；关键修复有二——①ZHIPU_API_URL 须用 Coding Plan 编程专用端点（/api/coding/paas/v4），标准按量端点对 5.3 系列报 1113 误示余额不足；②glm-5.3 系列为常思考模型，请求须 thinking:enabled（llm.ts 按型号自适应）
- evidence: C；服务器侧 testCompletion 实测返回真实生成文本（6.4s，零重试）；选型依据 TokenDance 比价（GLM 5.3 Flash ¥0.72/2.52 每百万 tokens，flash 档最低价之一）
- review: 账户为 GLM Coding Plan 包年订阅（额度 5h/周/MCP 三维计），不覆盖标准按量端点；密钥经隐藏输入写入 Convex 服务端，全程未入聊天或仓库
- conflicts: none
- next: 观察 NPC 真人对话质量与 Coding Plan 配额消耗（5h/周限额）；过载或配额告警时备选切 glm-4.7-flash（计费通过但偶发 1305 过载）
- verification: 连通测试通过 + 生产环境变量核验；兼容修复已入 git（llm.ts、set-deepseek-key.sh）

## [2026-08-31] decision | 城市页 sitemap 收录门禁决策 | city-sitemap-gating

- changed: 无内容变更；运营决策记录——城市页（南宁/桂林/玉林/防城港）接受"可访问但不进 sitemap"的现状
- evidence: C；生产库四城 `TownCityAsset` 均为导入草稿（`reviewer_id=None`，备注"等待补充来源、版权与事实核验"），公开端点按 `public_ready=true` 门禁返回空列表，静态页生成器相应不再收录城市页
- review: 决策由网站负责人确认（选项 A：合规优先）；四城回流 sitemap 的前提是运营补齐来源与版权核验并在后台将 `public_ready` 置真，届时自动回流，不做代码改动
- conflicts: 不解除既有"城市事实来源"未决冲突；与 85 张派生卡自动发布链 P0 问题相互独立
- unstructured: 本决策不产生新知识页；仅登记于日志
- next: 城市运营按审核清单补四城来源/版权/事实核验 → 后台逐城标记 `public_ready=true` → 验证 sitemap 回流；SEO 主体以知识卡 + 英文 TCM 页先行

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

## [2026-09-04] health_check | 夜间知识库迭代 | nightly-2026-09-04

- changed: 无新增知识信源；食药卡编译产物已收紧为 0 张的 `awaiting_human_review` 空快照，新增本轮审查报告
- evidence: A/C/D；本轮只做增量与健康检查，不将发布门禁实现、空快照或待审数据当作知识证据
- review: pending_review；生产库 2 条、测试库 10 条候选均为 `status=1`，e2e 库为 0，无已通过成果，未读取正文或摄取
- conflicts: 远程快照、seed 哈希、派生登记、英文卡公开端点、水印文件、三城体质判断文案和默认批准缺口未解除
- unstructured: 收件箱说明、食药卡空快照、门禁实现与未通过候选仅记日志；原因是不构成新信源、已通过成果或独立再加工价值
- verification: 见 [reviews/2026-09-04-nightly-knowledge-review.md](reviews/2026-09-04-nightly-knowledge-review.md)
- next: 知识运营与药典审核人逐条完成人工决定；隐私审核人处理 2 条生产待审成果；管理员、版权、城市运营和后端继续处理既有 P0/P1

## [2026-09-04 23:00] health_check | 夜间知识库迭代复查 | nightly-2026-09-04-2300

- changed: 相对同日 20:10 CST 基线无新增或变更知识信源；生产库待审成果从 2 条增至 3 条，同日审查报告升级为 v2
- evidence: A/C/D；本轮只作增量与健康检查，不读取待审正文，不将运行状态当作知识证据
- review: pending_review；生产库 3 条、测试库 10 条均为 `status=1`，e2e 库为 0；无 `status=2` 已通过成果
- conflicts: 21/22 登记本地文件哈希匹配，`src-seed-knowledge` 漂移；6 条远程来源快照/哈希、派生链、英文卡端点、水印文件、三城体质文案和默认批准缺口未解除
- unstructured: 新增的 1 条生产待审候选仅记状态增量；因未通过且可能涉及隐私，不读取、不摄取、不结构化
- verification: 见 [reviews/2026-09-04-nightly-knowledge-review.md](reviews/2026-09-04-nightly-knowledge-review.md)；相关测试 59 passed
- next: 运营/隐私审核人处理 3 条生产待审成果；其余角色按 v2 报告的 P0/P1 清单复核

## [2026-09-05] health_check | 夜间知识库迭代 | nightly-2026-09-05

- changed: 相对 2026-09-04 23:08 CST 基线无新增或变更知识信源；生产库待审成果从 3 条增至 4 条；新增本轮审查报告
- evidence: A/C/D；本轮只作增量与健康检查，不读取未通过候选正文，不将运行状态当作知识证据
- review: pending_review；生产库 4 条、测试库 10 条均为 `status=1`，e2e 库为 0；无 `status=2` 已通过成果
- conflicts: 21/22 登记本地文件哈希匹配，`src-seed-knowledge` 漂移；6 条远程来源快照/哈希、派生链、英文卡端点、水印文件、三城体质文案和默认批准缺口未解除
- unstructured: 新增的 1 条生产待审候选仅记状态增量；因未通过且可能涉及隐私，不读取、不摄取、不结构化
- verification: 见 [reviews/2026-09-05-nightly-knowledge-review.md](reviews/2026-09-05-nightly-knowledge-review.md)；相关测试 61 passed
- next: 运营/隐私审核人处理 4 条生产待审成果；其余角色按报告 P0/P1 清单复核

## [2026-09-06] ingest | 夜间知识库健康检查 | nightly-2026-09-06
- changed: review-nightly-2026-09-06 / version 1；更新 index 最新入口；新增结构化知识、图谱关系与 generated 草稿均为 0。
- evidence: D（本地审计）；截至 2026-09-06 23:03:28 CST，19 条来源、22 个登记本地文件/工件中 21 个哈希匹配；src-seed-knowledge 漂移。6 条远程来源缺 SHA-256，不视为字段完整。
- review: pending_review
- conflicts: [本轮审查](reviews/2026-09-06-nightly-knowledge-review.md)；远程快照、seed 版本、派生链、英文卡公开端点、public 水印、三城体质/调理文案、默认 status=2 和 5 个既有主题页 frontmatter 缺口仍待审。
- 不结构化：inbox/generated/raw 仅说明文件；扫描所得既有 README、service 实现与空卡快照无新增知识主张；缓存无知识价值；生产成果由 4 增至 5 条仅有审计价值且全部 status=1，测试库 10 条 status=1、e2e 0，不读取正文、不摄取。
- lint: 61 passed（81 条既有弃用警告）；9 个定向 JSON 可解析；30 个 Markdown 0 断链、8 个主题页 0 孤儿，已声明复核日期的主题页无过期项；5 个主题页缺 frontmatter，日期覆盖不完整。git diff --check 通过。
- next: 运营/隐私审核人处理 5 条生产待审成果；知识运营补来源/派生登记；管理员与城市内容负责人处理公开内容和版权风险。人工决定 0、卡片 0，未同步、未发布、未改生产代码/数据库/原始信源，未 push/PR。

## [2026-09-07] ingest | 夜间知识库健康检查 | nightly-2026-09-07
- changed: review-nightly-2026-09-07 / version 1；同步 index；15 个新增输入指纹见报告。
- evidence: D；运行时间 2026-09-07T23:04:06.353743+08:00；转换稿不是官方不可变原件。
- review: pending_review
- conflicts: [本轮审查](reviews/2026-09-07-nightly-knowledge-review.md)；新 PDF 快照/登记和独立测试缺失，既有 seed 漂移、6 远程来源与公开内容风险待审。
- 不结构化：新增转换稿及 14 个派生候选有复用价值但证据准入未完成，不重复建页；生产候选 5→6 均 status=1，仅统计、不读取正文；服务代码和说明文件无新增知识主张。
- lint: 21/22 登记本地哈希匹配；9 JSON 通过；62 passed、81 既有弃用警告；主题页 8，5 页缺 frontmatter。
- next: 运营补原件与正式登记，专业审核人核对映射，独立审核人执行候选测试，隐私审核人处理 6 条生产成果。未发布或改生产数据。

## [2026-09-08] ingest | 夜间健康检查 | nightly-2026-09-08
- changed: review-nightly-2026-09-08 / v1；index 最新入口；运行时间 2026-09-08T23:03:36.846254+08:00
- evidence: D；本地哈希、只读状态聚合与静态检查
- review: pending_review
- conflicts: [本轮审查](reviews/2026-09-08-nightly-knowledge-review.md)；seed 漂移、6 远程缺快照、公开内容与来源门禁冲突未解除
- value: 无新增信源；15 既有候选哈希未变，证据门禁未齐，暂不结构化；新增 1 条生产待审成果仅状态审计，不结构化；README/实现代码无新增知识主张，不结构化
- lint: 21/22 哈希匹配；16 JSON 通过；无断链/主题孤儿；5 页缺 frontmatter；19 历史审查超过复查日；63 passed，81 warnings
- next: 运营审核 7 条待审成果；来源负责人补快照/派生登记；管理员与专业审核人处理公开门禁及文案。未发布。

## [2026-09-10] ingest | 夜间知识库补执行健康检查 | review-nightly-2026-09-10
- changed: review-nightly-2026-09-10 / v1；更新 index；实际执行 07:29 CST，相对 09-08 23:03:58 基线。
- evidence: D（本地检查证据；不新增医疗或城市事实主张）
- review: pending_review
- conflicts: src-seed-knowledge 哈希漂移；6 远程来源缺快照/哈希；PDF 原件与派生链登记、公开英文卡、三城体质文案、默认 status=2、水印版权及页面规范缺口继续待审。
- 不结构化：15 个候选输入哈希未变且证据门禁未满足；15 个服务实现、README 和空卡快照无新增知识主张；新增 1 条 NPC 待审成果只做状态审计，不读取正文。新增知识页、图谱关系与成果草稿均 0。
- lint: 19 来源、21/22 本地哈希匹配；17 JSON 可解析；写入前 32 Markdown 无断链、8 主题无孤儿；5 页缺 frontmatter，21 份历史审查超过复查日；63 passed / 81 warnings（9.56s）。
- next: 运营/隐私审核人处理 8 条 status=1 成果；知识运营补来源证据与登记；专业审核人复核 106 条目录和三城文案；管理员/版权/后端负责人处理公开与默认批准风险。
- boundary: 原始信源、manifest、生产代码与生产数据库未修改；未同步、批准、发布、push 或 PR；未执行前端构建/回滚演练。详见 [本轮审查](reviews/2026-09-10-nightly-knowledge-review.md)。


## [2026-09-12] ingest | 夜间健康检查 | nightly-2026-09-12
- changed: review-nightly-2026-09-12 / v1；index 最新审查入口；新增知识页、图谱与成果摘要均为 0。
- evidence: D；本地只读状态和哈希审计，不构成医疗或城市事实核验。
- review: pending_review
- conflicts: 见 [本轮报告](reviews/2026-09-12-nightly-knowledge-review.md)。19 来源、22 本地对象中 21 哈希匹配，seed 漂移，6 远程来源缺快照/哈希；5 主题缺 frontmatter，22 历史审查过期。
- value: 无新资料；15 个候选哈希不变且原始 PDF/正式登记缺失，暂不结构化；既有 README/实现代码/空卡无新知识主张，不结构化。新增 1 条生产待审成果仅有状态审计价值，不结构化。
- lint: 17 JSON 可解析；最终 34 Markdown 无断链、8 主题无孤儿；63 passed / 81 warnings（11.32s）；git diff --check 通过。生产候选 9 条均 status=1，测试 10、e2e 0；未读取候选正文。食药卡和人工决定均 0。
- next: 运营/隐私审核人处理 9 条候选；知识运营补快照、版本和派生登记；专业审核人复核食药条目与三城文案；管理员/版权/后端负责人处理公开门禁、默认批准与水印资产。未修改生产代码/生产数据库、原始信源或 manifest，未同步、发布、push 或 PR。

## [2026-09-24] compile | 二十四节气当令食养卡草稿 | src-solar-terms-2026
- changed: seasonal-food-24-terms-2026 / v1（24 张卡：23 张 pending_review + 立秋由已审核卡 seasonal-autumn 覆盖标记 superseded）；新增编译产物 data/seasonal_food_cards.json（初始 0 卡，awaiting_human_review）。
- evidence: C；当令食材与家常做法为传统食俗项目整理，未逐条外部文献核证，需运营事实核对 + 老中医食养边界复核后方可公开。
- review: pending_review；签核入口 knowledge/catalog/seasonal_food_review_decisions.json（同一卡需 doctor 与 operator/admin 双 approve），门禁由 scripts/compile_seasonal_food_cards.py 强制并有测试覆盖（tests/test_seasonal_food.py 6 项）。
- conflicts: none；立秋既有已审核卡 seasonal-autumn 继续生效，新卡标 superseded 不参与编译。
- next: 运营与老中医逐卡签核（重点关注各卡 review_focus：苦杏仁毒性、附子不入菜、蚕豆病、扁豆熟制等）；签核后重跑编译脚本并重启 herbal-town-api，当令卡即出现在 /api/town/public/solar-term 与研习地图。

## [2026-10-11] ingest | 四城地图资产治理 | city-map-candidates-2026-10-11
- changed: 三城带水印 PNG/JSON 原件移入 `knowledge/raw/attachments/city-maps-pending/`，新图仅保存于 `knowledge/raw/attachments/city-map-candidates-2026-10-11/`；新增 4 份城市资料包报告、候选生成 manifest；没有新增已审核知识页或图谱关系。
- evidence: D；本地文件 SHA-256、生成记录与城市政府网页线索（尚未保存网页快照和逐条核验）。
- review: 新图 `draft`；旧三城素材 `pending_review`，南宁现有视觉保留但新增用途仍待人工签核。
- conflicts: 旧三城 JSON 的登记哈希与现存文件不符，已按移入非公开区的文件重算；图与网格尺寸不一致，不能发布或用于 NPC/名片。
- value: 地图资产与来源台账有复用价值；仅记录资产和审核缺口，不把风格图转成城市知识主张。
- next: 运营核对城市事实与食养资料，版权/安全负责人审核图像，技术重建网格并跑可达性，管理员逐城签核；未批准前不进入公共 API。

## [2026-10-11] compile | 桂林象鼻山视觉候选修订 | city-map-guilin-elephant-v2
- changed: 保留初版候选，另存含漓江、水月洞和象鼻山意象的第二版图；第三版因造型过于刻意被用户否决，不纳入项目候选。
- evidence: D；生成提示词和文件哈希见 `knowledge/raw/manifests/city-map-candidates-2026-10-11.json`；象山景区事实线索见城市资料包报告，未完成来源快照与逐项核验。
- review: draft；只确定视觉偏好，不代表事实、版权、网格或公开发布签核。
- conflicts: 新图尺寸仍与运行时网格不一致，不能直接替换公开地图。
- next: 运营和素材审核人确认视觉与来源，技术重建碰撞/采集点后再做可达性和发布验收。

## [2026-10-11] review | 桂林视觉候选选版 | city-map-guilin-v1
- changed: 用户最终选择最初第一版 `guilin.png`；第二版改为未采用的内部试稿，第三版不纳入项目。
- evidence: D；用户视觉偏好确认，不是景区事实或地图可达性证据。
- review: draft；事实、版权、内容安全、网格和正式发布仍待审核。
- next: 仅以第一版作为后续人工审核和网格重建起点，不把试稿混入公共构建。

## [2026-10-13] compile | 桂林 12 点内容候选与来源核对 | city-guilin-learning
- changed: `city-guilin-learning` / v1；结构化 12 个采集点候选，补充 3 条地方文化事实的来源位置；无公开知识卡、NPC 或图谱关系。
- evidence: A（文旅部和广西人大网网页）；B（农业农村部网站转载农民日报）；D（用户选定原图仅支持画面观察）。网页原件快照与 SHA-256 仍缺失。
- review: pending_review；运营、事实、版权、安全、管理员均未签核。
- conflicts: 广西教育厅 PDF 与卫健委网页暂无法核对原件；转载报道中健康功效采访说法不采用。所选图是虚构地图，不代表真实景区路径。
- next: 保存三份网页原始快照/哈希并复核位置；逐点人工审核后才可录入服务端待审记录；整包审核及真机走查通过后再发布地图和内容。

## [2026-10-14] review | 桂林首版地图使用范围与油茶来源校正 | city-guilin-learning
- changed: `city-guilin-learning` / v1 待审修订；项目负责人确认选定第一版生成图可用于网页游戏、截图和分享图；恭城油茶候选改用文旅部乡村旅游线路第五节，后端新增 12 点待审种子，未新增公开知识或图谱关系。
- evidence: A（文旅部景区、恭城乡村旅游线路及广西人大网可定位页面）；D（用户对生成图用途的明确确认，仅限选定图）；官方网页原件快照与 SHA-256 尚缺失。
- review: pending_review；图像使用范围已由项目负责人确认，但逐点事实、内容安全、其他素材权利和整包发布未签核。
- conflicts: 旧油茶转载报道的网页抽取结果不稳定，改用能直接定位‘特色美食’条目的文旅部资料；不采用健康功效采访说法。
- next: 保存三份在用网页的不可变快照并完成版权/事实/安全复核，记录 12 点版本与审核人，逐段真机路测；整包门禁通过前仍不进入公共 API 或 NPC。
