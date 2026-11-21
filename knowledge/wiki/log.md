# 知识库迭代日志

## [2026-11-21] decision | 隐私政策与单独同意列为体质测评开关前置 | privacy-gate-decision

- changed: constitution.py 门禁说明与 503 文案更新（前置四项：内容复核/隐私政策上线/单独同意交互/管理员开启）；Miaoda 梳理文档 §4 门禁补第 6-7 条、§6 拍板记录更新（决策①②标记已启动，提交 27675be）
- evidence: D（治理决策）；PIPL 敏感个人信息单独同意与告知义务为框架性依据，具体条款适用待法务核对
- review: pending_review；隐私政策与服务条款文本由 AI 员工起草、法务门禁照旧
- conflicts: 全站隐私政策与服务条款此前缺失（既有缺口，非本次引入）——覆盖范围必须包含既有处理活动（注册/问诊/舌诊/投稿/挑战联系方式），不能只写新增功能
- unstructured: 门禁决策不入 wiki 索引
- next: AI 员工起草隐私政策与服务条款（法务门禁）→ 管理员定稿上线 → ZCode 侧实现单独同意交互与同意记录（user_id+时间戳+政策版本，合规问责记录非健康数据）→ 四项前置齐备后管理员开启 CONSTITUTION_ASSESSMENT_ENABLED
- verification: pytest test_gate_disabled_returns_503 于文案更新后复跑通过（7/7）

## [2026-11-21] verify | 体质测评监管定位双核验（服务定位+器械界定） | constitution-compliance-check

- changed: 无知识页/公开接口变更；新增 `docs/design/合规核验-体质测评定位-20261121.md`。核验一：本站体质测评落在《中医养生保健服务规范（试行）》（国中医药结合发〔2023〕3 号）第五条"中医健康状态辨识与评估"服务项内；核验二：按《人工智能医用软件产品分类界定指导原则》（2021 年第 47 号），纯量表统计工具不作为医疗器械管理
- evidence: A-（规范第五条经两处独立检索交叉一致；官方原文页 natcm.gov.cn 抓取被重置，对外公示前需人工复核逐字）；器械界定引指导原则公开摘要
- review: pending_review；核验结论以四道闸门（登录/开关/零持久化/无建议输出）为前提，任一移除即失效
- conflicts: 修正一处既往表述——本站此前引用"规范（试行）2018"不准，现行有效文号是 2023-3 号；市售带舌面脉采集的"体质辨识仪"为二类器械（注册），与本站纯问卷工具不同类
- unstructured: 合规核验文档为策略文档，不入 wiki 索引
- next: 官方原文页人工复核第五条逐字（对外公示前）；可选向省药监申请分类界定书面确认归档
- verification: 文档层核验，未改动生产代码/数据库/原始信源

## [2026-11-21] implement | 信源核验首批实测（政府门户可达性更正） | source-verification-pilot

- changed: ①`docs/信源核验清单-20261121.md` 新增第七节「已定位入口与可达性实测」，并**更正**环境限制表述；②本条日志。
- evidence: A（`nanning.gov.cn` 门户正文实测取回；`guilin.gov.cn` 栏目在检索中命中；`gxyyzwy.com` 直连 transport error；Bing 无 `setlang` 参数时中文查询返回无关海外内容）。C（药用植物园机构属性仅由检索摘要与分所页面旁证，未逐字核官网正文）
- review: pending_review；**更正**：此前"中文官方站全部失败"的表述过强——政府门户可达，失败的是景区／场馆官网与自治区级站；未取得任何一条信源的 URL／快照／哈希，六条 ★ 均未完成核验
- conflicts: 药用植物园官网正文无法取得，而其"研究机构"断言直接影响文案措辞——已列入待办（降级写法或换用 `implad.ac.cn` 旁证）
- unstructured: 本轮为可达性实测与入口定位，不产生新信源登记
- next: 在 `nanning.gov.cn` 站内检索"三街两巷""南宁孔庙"；取 `guilin.gov.cn` 桂林概况核市花；为可达的门户页登记 URL 与快照
- verification: 仅实读与检索；未登记任何新信源、未改动生产数据

## [2026-11-21] implement | 信源核验清单（32 条）与城市信源现状更正 | source-verification-list

- changed: 新增 `docs/信源核验清单-20261121.md`（四城 32 行，逐条列"断言／建议权威出处与检索词／取不到时的降级写法"，含 6 条无需外部来源的表述与执行注意）；`docs/项目优化计划-跨境医旅文化体验层-20261121.md` §十一,更新信源登记状态与清单链接。
- evidence: A（`manifests/sources.json` 实读：9 条城市信源 `src-town-scene-catalog`／`src-city-assets-*`／`src-ai-town-runtime-*` 均无 URL、状态 pending_review）；环境限制为实测（直连中文官方站失败、Bing 检索被代理串改为无关结果）；断言与出处判断为 D
- review: pending_review；清单本身不是核验结果，需内容运营在浏览器侧逐条取 URL 与快照后，才算关闭本项
- conflicts: 城市事实此前以"整理口径"引用（如"广西文旅厅：xxx"），但无任何对应 URL 或哈希登记，属不可核验背书；清单给出逐条降级写法以防静默删除
- unstructured: 清单属运营工作单，不入 wiki 索引；未登记任何新信源（不登记未核地址）
- next: 内容运营按清单取 URL 与快照 → 计算 SHA-256 → 管理员登记 → 按降级写法收口无出处条目
- verification: 仅实读与文档编辑；未改动生产 JSON、引擎、图片或数据库

## [2026-11-21] implement | Phase 1 到访决策层骨架与 Phase 0 收尾状态更新 | phase1-visit-layer-draft

- changed: ①新增 `docs/Phase1-到访决策层骨架-20261121.md`（线路说明模板、南宁两条线路示例、到访前 FAQ 6 问、咨询入口规则、门禁 7 条、待办）；②`docs/项目优化计划-跨境医旅文化体验层-20261121.md` §十一 更新 Phase 0 剩余项与 Phase 1 状态。
- evidence: A（点位名与场景现状实读）；线路设计与 FAQ 措辞为 D（产品文案方案，需复核）
- review: pending_review；线路与 FAQ 需老中医复核；桂林线路待三城清理上线后补；B 类疗效文案复核仍未开始
- conflicts: 用户指示"真实项目中图片应去水印"——与后端 `watermark_status=pending-removal`、`asset_status_note`（水印清除后方可发布）一致；本环境缺 PIL／exiftool，EXIF 未能解析；同日误用 public 载荷覆写四份后端权利门禁文件，已从 HEAD 恢复
- unstructured: Phase 1 骨架与后端恢复均不产生知识页，不入索引
- next: 老中医复核 B 类候选稿与 Phase 1 文案 → 执行 `--apply --content` → 图片去水印与权利登记 → 信源逐条登记
- verification: 仅文档编辑与实读；未改动生产 JSON、引擎代码、图片、数据库或部署

## [2026-11-21] implement | 体质测评与就诊准备单（Miaoda 梳理决策①②拍板后启动） | constitution-preintake-20261121

- changed: 新增来源登记 2 条（src-gbt-46939-2025 国标待全文、src-miaoda-constitution-quiz 29 题量表派生件）；9 张体质概念页（concepts/constitution-*-2026.md，pending_review）；clinic 新 router constitution.py（转化分算法，特性开关默认关闭=接口 503）；29 题量表 JSON（app/data/constitution_questions.json）；NPC 预问诊模板白名单+急症词表+边界话术（convex/agent/preIntake.ts）。契约登记 /api/town/constitution/assess 已插入 openapi.yaml 与 main.py 接线（均未提交，随 AI 员工在途 openapi 变更合并提交，避免混合提交）
- evidence: B（国标号经公开报道核验：2025-12-31 发布/2026-04-01 实施/王琦团队起草；官方全文待获取后核哈希）；量表转写 D 级派生件；9 体质分类特征为公开摘要
- review: pending_review；两处老中医复核门禁（9 体质卡 + 预问诊模板与急症词表）；管理员开启 CONSTITUTION_ASSESSMENT_ENABLED 前接口恒 503
- conflicts: 实测 29 题（8 体质×3 + 特禀质×5）与原型宣传"27 题"不符，已记入量表待核；量表标签为同意度口径与国标频度量表不一致；Miaoda ai-health-advisor 为"个性化调理建议"路线，仅借其边界句式，其药材功效库与个性化建议逻辑不可复制
- unstructured: 预问诊摘要属于运行时工具非知识页；镜像代码（2815 文件）仅作参照不入库
- next: 获取 GB/T 官方全文并核哈希 → 老中医复核 9 卡与模板 → 管理员开开关 → 接线（main.py/openapi）随在途变更合入 → 健康档案持久化另行立项
- verification: 新增 pytest 7/7、jest 6/6；契约-运行时 constitution 零错配（statSync 对账同前）；全量测试 4 失败均为并行在途工作既有项（city_asset×2、契约全库差异、npc 政策），与本次变更无关

## [2026-11-21] implement | 四城地图层清理执行（A1/A2/A4 + 引擎标签） | guangxi-map-cleanup-applied

- changed: ①新增 `demo/tools/migrate_guangxi_cleanup.mjs`（dry-run 默认，`--apply`/`--include-backend`/`--content` 开关，自动备份与禁用词断言）；②`ai-town/public/canvas-town/js/engine.js` 标签按 `at_kind` 分流（B1 修复）；③四城 `cities/*.json` 应用 A1/A2/A4：三城"经方辨证入口"下线、四城 `jyiguan` 改名"本草体验馆"、南宁 `yaopu` 改名"邕城本草食集"、南宁民族博物馆场景摘除 clinic 跳转、NPC 文案同步；④四份 `.bak` 备份；⑤`docs/三城清理执行工单-20261121.md` 新增第九节执行记录。
- evidence: A（脚本 dry-run 与 `--apply` 输出可复现；四城 public JSON 与四份后端副本的禁用词检索均为 0；`node --check engine.js` 通过）
- review: pending_review；B 类疗效文案未写入（`--content` 未开启，需老中医复核）；"经方医馆"作为 /clinic/ 产品品牌的对外承诺是否移除，属未决决策
- conflicts: 脚本执行中拦下四处缺陷——描述替换误伤、`clinicLabel` 未清空、替换文案自身含"辨证/问诊"导致断言自我命中、以及一个此前未查出的违规点（南宁 `yaopu.desc` 写"抓药问诊之地"）；另发现 `/clinic/` 的对外宣传（结构化问诊、舌脉体质）仍在公开站点，地图层改名不足以消除矛盾
- unstructured: 清理属数据与前端标签层，不产生知识页；后端副本同步写入但被 gitignore，未进入版本提交
- next: 老中医复核 B 类候选稿后执行 `--apply --content` → 处理"数字医馆"残留文案 → 决策 `/clinic/` 对外承诺 → 信源登记与 EXIF/图片权利
- verification: 已实跑脚本并核验四城与后端副本零禁用词；未提交、未合并、未部署

## [2026-11-21] implement | P0 收尾：执行工单、事实核验表与图片技术核查 | p0-closing-workorder

- changed: 新增 `docs/三城清理执行工单-20261121.md`（A 类安全项：下线/改名/引擎/登录入口；B 类文案待复核；C1 图片核查；事实核验表；验收清单）；`knowledge/wiki/city/guangxi-inventory.md` 新增第七节"P0 收尾进展"并记录图片技术核查结果。
- evidence: A（图片技术核查可复现：四张 cities png 均 1216×832 含 EXIF；`nanning_ticket.png` 与 `nanning.png` SHA-256 完全相同 `0ba54f0664ea…`；四张 previews 为 608×416 半尺寸无元数据）；候选稿断言核验为 D（事实/习俗/观点分级与处置）
- review: pending_review；A 类四项无需内容复核，可立即执行；B 类需老中医复核后应用；EXIF 未解析（环境无工具），权利归属待外部确认
- conflicts: 事实核验发现候选稿仍有 11 处断言需来源或待核（含"桂林市花=桂花""九种体质""玉林药材集散地"等事实类）；EXIF 存在但未解析，无法判断是否含拍摄设备信息
- unstructured: 执行工单属运营文档，不入 wiki 索引；四张图的哈希已记录在案，作为后续"移除统一元数据"的基线
- next: 执行 A 类四项 → 提交老中医复核 B 类候选稿 → 逐点位取 URL 与哈希登记信源 → 解析 EXIF 并确认图片权利 → P0 门禁收口
- verification: 仅实读、哈希与技术核查、文档编辑；未改动生产 JSON、引擎代码、图片或数据库

## [2026-11-21] implement | 三城清理候选稿与越界口径更正 | guangxi-three-cities-cleanup

- changed: 四份产出。①`knowledge/wiki/city/guangxi-inventory.md` 升至 v2：越界口径由 8 处更正为 **16 处**，新增跨城结构体检 8 项（S1–S8）；②新增 `knowledge/inbox/2026-11-21-guilin-fangchenggang-yulin-cleanup-candidate.json`（三城 18 场景完整改写 + 改名 + emoji 修正，candidate 未覆盖生产数据）；③`docs/项目优化计划-跨境医旅文化体验层-20261121.md` §十一 的 Phase 0 进度更正；④本条日志。
- evidence: A（四份城市 JSON 全部实读，18 场景原文逐字记录）；越界判定为 D（依七条承诺）；"南方最大中药材市场"是否属实**未核**，候选稿已先降级表述并登记缺口
- review: pending_review；三城改写与"经方辨证入口"下线需老中医复核 + 管理员拍板后应用；候选稿不覆盖生产数据
- conflicts: **越界口径更正**——首版称 8 处，实为 16 处（疗效与断言 10 + 功能承诺 6），漏检因首版关键词表未含"辨证／问诊／诊断"；三城各有一处"经方辨证入口"，文案含真实医家姓名（倪海厦）与"结构化问诊"，风险高于疗效词；南宁/三城的 `at` 字段语义不一致（来源 vs 看点）；两个场景 `art` 为中文词（桂花、海带）
- unstructured: 改写稿与体检结果属运营/内容文档，不入 wiki 索引；版权核查、信源处置、点位名统一三项仍未完成
- next: 管理员拍板 4 项决定（沿用南宁打磨清单）+ 老中医复核三城候选稿 → 应用候选稿与点位改名 → 引擎 `at_kind` 分流 → 版权核查
- verification: 仅实读与文档编辑；未改动生产 JSON、引擎代码、图片或数据库，线上接口仅只读实测

## [2026-11-21] implement | 南宁城市打磨（渲染路径核验与改写候选稿） | nanning-polish

- changed: 新增 `docs/南宁城市打磨清单-20261121.md`（4 项阻断级 + 14 场景改写 + 5 项素材数据 + 4 项待拍板决定项）与 `knowledge/inbox/2026-11-21-nanning-scenes-polish-candidate.json`（候选稿，未覆盖生产数据）；重写 `knowledge/wiki/city/nanning.md` 为 v2，补入渲染路径实测与打磨状态。
- evidence: A（`nanning.json` 7 点位 14 场景的字段与 emoji 实读；`engine.js` `openScene` 渲染契约实读；线上 `/api/town/content/nanning` 实测返回 `items: []`、`total: 0`，确认当前走 JSON 兜底路径）；14 处 `at` 信源是否真实对应公开资料：**未核**（均无登记来源佐证）；改写与改名建议为 D
- review: pending_review；B1 引擎标签、B2 信源处置、B3 点位改名、B4 登录入口迁移四项待管理员拍板；候选稿需老中医复核后应用
- conflicts: 兜底路径把 `s.at` 显示在「食材 / 来源」下、`s.bt` 显示在「做法与边界」下，而 14 场景无食材/做法字段，构成线上可见的标签错位（B1）；`yaopu`=同仁药铺、`jyiguan`=经方医馆 与"只做文化"定位不一致（B3）；`clinic:true` 挂在博物馆场景（B4）
- unstructured: 打磨清单与候选稿为运营/内容文档，不入 wiki 索引、不建实体；改名、引擎标签与入口迁移建议均未执行
- next: 用户拍板 4 项决定 → 应用候选稿（不含内容审核的 B1 可先行）→ 老中医复核 → 同步 nanning.json 并更新地图版本与资源哈希
- verification: 仅实读与文档编辑，线上接口只读实测；未改动生产 JSON、引擎代码、图片或数据库

## [2026-11-21] implement | 广告政策 v0.2 与广西 Phase 0 盘点产出 | ads-v02-and-guangxi-inventory

- changed: 六项产出。①`docs/广告合作政策与披露页-骨架-20261121.md` 升至 v0.2（新增 §1.7 核验范围声明与双门分离、§1.6 第 8 项、§2.2 声明、§2.3 核验日期/复验到期日、§1.10 第 6/7 条）；②`docs/广告投放-可接与不可接清单-20261121.md` 升至 v0.2（新增 §2.3 文化主张溯源规则、一票否决第 6 条、红灯第 8 项、留档增信源）；③`docs/项目优化计划-跨境医旅文化体验层-20261121.md` 新增 §十一 决策记录（五项拍板）与 Phase 0 当日进度；④新增 `knowledge/wiki/city/guangxi-inventory.md`；⑤`guangxi-four-cities.md` 增加盘点交叉链接；⑥Phase 0 启动并于当日完成盘点
- evidence: A（四城 JSON 实读，zone 名称与现行原文逐字记录）；图片权利与来源 URL 缺口为 C；改写方向为 D（依七条承诺与 safety 页边界）
- review: pending_review；疗效表述改写稿需老中医复核后方可上线；三城 jyiguan 的"在线辨证"承诺在体质测评立项前不得保留对外版本
- conflicts: 桂林 3 处、玉林 1 处、防城港 1 处疗效表述，加三城"在线辨证"承诺，与七条承诺第 1/2/3 条直接冲突；南宁现行文案已为合规版，作为三城改写模板引用
- unstructured: 广告政策与盘点属运营／策略文档，不入 wiki 索引、不建实体；改写清单属已登记冲突的工作项
- next: 老中医复核改写稿 → 内容运营改三城 → 图片版权核查 → 三城 `public_ready` 门禁；英文线待 P0 三项答复
- verification: 仅文档编辑与 JSON 实读，未编译、未发布、未改动生产数据与数据库

## [2026-11-21] decision | 跨境医旅对标文档归口合并 | crossborder-plan-consolidate

- changed: 无知识页／代码变更；三份并行文档归口为一。正式计划 `docs/项目优化计划-跨境医旅文化体验层-20261121.md` 新增「一手核验附录」A.1–A.5；`docs/design/跨境医旅对标拆解与优化计划-20261121.md` 保留为一手核验存档（战略计划部分并入正式计划，其 P0／P1／P2 编号不再作为执行口径）；`docs/案例拆解-三个参照对象-20261121.md` 标记为并入存档，不再单独维护。三份文档均未删除。
- evidence: A；喀拉拉 `/ayurveda-centres`（认证分级 Ayur Diamond／Gold／Silver + Green Leaf／Olive Leaf、四维筛选、极简字段且零疗效表述）与 Bumrungrad `/en/patient-services/medical-coordination-office`（"complimentary" 定位、30+ 国 10+ 语言团队、Pre-arrival／Upon arrival／Pre-discharge 三阶段清单）由本会话亲自抓取复核，与库内既有核验条目一致
- review: pending_review；两处更正写入正式计划 A.5——核验存档的 `/town/city/nanning/` 落点在现行站点路径中不存在；体质测评（GB/T 46939—2025）来源未登记、立项与老中医复核未完成，不进入本计划（如需请单独立案）
- conflicts: 三份文档内容重叠、且存在两套阶段编号（Phase 0–4 vs P0／P1／P2）易混；已通过归口与 A.5 对照表解决，未删除任何文档
- next: 用户拍板正式计划第五节五项决策 → 启动 Phase 0 广西资源盘点，产出 `knowledge/wiki/city/guangxi-inventory.md`
- verification: 仅文档编辑与一手复核，未编译、未发布、未改动生产数据与数据库

## [2026-11-21] decision | 对标一手核验与增补（对照 cross-border-plan-draft） | crossborder-benchmark-verify

- changed: 无知识页/公开接口变更；新增 `docs/design/跨境医旅对标拆解与优化计划-20261121.md`（draft、未审核）。对既有 plan-draft 做一手官网核验并增补：喀拉拉认证体系确切名称与结构（Ayur Diamond/Gold/Silver + Green/Olive Leaf，颁发方原文）、名录四维筛选与**极简字段+零疗效表述**范式、Bumrungrad 患者旅程三阶段逐项摩擦清单、Chiva-Som 部分升级为一手（评估→个性化→follow-up 原文引用）
- evidence: A（keralatourism.org/ayurveda、/ayurveda-centres、bumrungrad.com/en/patient-services/medical-coordination-office 一手抓取，引用逐字）；Chiva-Som 为博客页（C 级，产品列表页仍待核）；计划取舍 D 级
- review: pending_review；与 cross-border-plan-draft 并存不互斥——本条为一手核验层，确认其方向判断（TCM wellness 定位、名录范式、B2B 招商）与官网证据一致，并新增 9 项可对照清单
- conflicts: 喀拉拉内容线含疗效表述与药方（"Brahmi Ghrutha is used in the treatment of epilepsy..."）——有医疗资质背书，本站不可复制，已作红线反例存档；两版拆解文档落位不一（docs/ 根 vs docs/design/），建议归口
- unstructured: 拆解与清单是策略文档，不入 wiki 索引；喀拉拉认证分级判定标准在其官网未见（认证指南链接指向 Grihasthali），引用其分级名称时标注待核
- next: 管理员对比两版取其精华（建议：以其 Phase 框架 + 本文核验事实与名录范式合并为正式计划）→ 拍板 P0（广西承接/名录升级/英文定位页/safety 但书）
- verification: 官网引用均有 URL 与逐字原文；未改动生产代码、数据库、原始信源及他人草稿

## [2026-11-21] decision | Miaoda 原型资产梳理与健康问询医馆融合方案 | miaoda-afu-alignment

- changed: 无知识页/图谱/公开接口变更；新增 `docs/design/Miaoda资产梳理与健康问询医馆融合-20261121.md`（draft、未审核）。裁决：国标体质测评迁内容逻辑（27 题问卷+转化分算法入 clinic、9 体质入知识契约待老中医复核）、调理原则表拆解（饮食方向可降级为食养文化，药材/穴位疗法不进公开侧）、健康档案新建于 clinic 侧、中央厨房概念迁实现不迁（版权与交易红线）、登录/Onboarding/小镇经营不迁
- evidence: D；产品策略取舍与架构裁决，无真伪主张。GB/T 46939—2025 引用自 Miaoda 原型文案，正式采用前须登记官方文本为来源并核哈希（拟 B 级）
- review: pending_review；三项立项决策（体质测评/预问诊摘要/菜单页）均待管理员确认，未评审前保持 draft 不进公开侧
- conflicts: Miaoda 调理原则表含药材推荐与穴位疗法（疗法建议，公开侧红线）；中央厨房示例图来自 image_search（版权不明）；手机验证码登录与主站 auth 体系并行会构成冗余
- unstructured: 梳理文档本身不是医学知识页，不入 wiki/ 索引、不建实体；9 体质知识卡须待来源登记与立项后再编译
- next: 管理员确认三项立项 → 登记国标来源 → 编制 9 体质卡（老中医复核）→ 预问诊摘要走 handoff 票据扩展设计
- verification: 仅文档落位；未读取 Miaoda 仓库代码本体（仅构建日志），未改动生产代码/数据库/原始信源

## [2026-11-21] plan | 跨境医旅文化体验层：案例拆解与优化计划 | cross-border-plan-draft

- changed: 无知识页与代码变更；新增 `docs/案例拆解-三个参照对象-20261121.md`（喀拉拉阿育吠陀、Bumrungrad、Chiva-Som／Lanserhof，各含可对照清单）与 `docs/项目优化计划-跨境医旅文化体验层-20261121.md`（Phase 0–4，状态为"方案、未启动、待拍板"）
- evidence: A/C/D 分级——Kerala 品牌页与 Bumrungrad 首页为本次自验（分块结构、多语种与国际患者服务入口实读）；Chiva-Som／Lanserhof 按行业通识标 C（未核一手页）；定位、阶段与门禁标 D（策略取舍）
- review: pending_review；计划未启动，五项决策待拍板；英文线维持关闭（词盘策略设定的 P0 软截止 2026-11-21 已到，无正面答复前不开 `/en/`）
- conflicts: 沿用 `city-guangxi-four-cities` 未决冲突——桂林／防城港／玉林运行时文案的疗效表述未清理前不得对外推广，本计划将其列为 Phase 0 门禁而非新增内容
- unstructured: 案例拆解与优化计划非可编译医学知识，不入 wiki 索引、不建实体或图谱关系，仅登记日志
- next: 用户拍板五项决策 → 启动 Phase 0 广西资源盘点，产出 `knowledge/wiki/city/guangxi-inventory.md`
- verification: 仅文档落位，未编译、未发布、未改动生产数据或数据库

## [2026-11-21] decision | 广告合作政策与接单清单骨架 | ads-policy-draft

- changed: 无知识页变更；新增 `docs/广告合作政策与披露页-骨架-20261121.md` 与 `docs/广告投放-可接与不可接清单-20261121.md`（draft、未审核）。定位为跨境医旅线的运营补充收入试水：仅做机构品牌与体验信息展示，不接疗效素材、不做套餐页与收单、广告不进 NPC 与知识审核链
- evidence: D；属经营策略取舍。法律依据均标"待法务核对"，草稿未引用任何具体条文号或罚则；素材禁词表为风险控制的写法建议，非合规结论
- review: pending_review；法务核对前不得对外发布条文类表述；safety 第 6 条措辞须同步修订后才可上页
- conflicts: 草稿与 /town/safety/ 第 6 条现行绝对表述不一致，已给出修订建议；未改动 safety 页，避免静默变更
- unstructured: 政策骨架与接单清单不是可编译的医学知识，不入 wiki/ 索引，不建实体或图谱关系，仅登记于日志并在 docs/ 留存
- next: 法务核对广告/医疗广告/跨境条文 → 管理员确认商标第 35/39/41 类检索 → 决定是否进入页面开发与静态路径登记
- verification: 仅文档落位，未编译、未发布、未改动生产数据或数据库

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
