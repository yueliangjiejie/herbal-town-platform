---
knowledge_id: review-nightly-2026-09-07
kind: review
status: pending_review
version: 1
source_ids: [pending_raw_snapshot_nhc_food_medicinal_catalog_2021]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-09-07
next_review_at: 2026-09-08
---

# 2026-09-07 夜间知识库迭代审查

## 处理范围与增量结论

扫描 inbox/generated/raw、生产 data/services、四城运行时与目录文件。相对 2026-09-06 23:03:28 CST，新增 1 份转换草稿和 14 个派生候选文件；其他扫描目录无晚于基线的非缓存文件。生产库候选从 5 增至 6，均 status=1；测试库 10 条 status=1，e2e 0。已通过成果为 0，未读取正文或摄取。

## 结构化条目与价值判定

新增正式知识页、KnowledgeItem、图谱关系、NPC 草稿均为 0。新增资料“食药物质目录管理规定”具有可复用审核方法及培训价值；已有候选包已覆盖框架、原则、案例与术语，避免重复建页。原始 PDF 不可变快照缺失，页码/条款待复核，候选独立压力测试未完成，因此仅保留原有 pending_review 候选，不把其 verified 字样当作人工批准。

## 仅记日志条目

- 15 个输入文件：有潜在结构化价值，但证据准入未完成，暂不结构化；记录指纹与待审核清单。
- 新增 1 条未通过生产 NPC 成果：仅状态审计价值，不读取正文、不结构化。
- 既有 README、服务代码和空卡快照：无新增知识主张，不结构化。

## 新来源与派生候选登记备忘

临时 source_id：`pending_raw_snapshot_nhc_food_medicinal_catalog_2021`；版本：草稿标注国卫食品发〔2021〕36号 / 2021·11，采集日期 2026-09-07。来源机构为草稿声称的国家卫生健康委，本轮未重新验证远程 PDF。下表哈希仅证明本地转换稿/派生文件，不是官方 PDF 哈希。

证据等级：D（待核转换稿，不能继承官方原文的 A 级）；版权/授权：待核，公开范围：internal_audit_only；状态：pending_review。现有转换稿明确要求取得 PDF 快照后才进入正式 manifest/知识索引，本轮保留临时 ID，仅在审查备忘登记，不伪造正式来源记录，不改原稿。正式登记仍待完成。

| 本地输入路径 | SHA-256 |
|---|---|
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/BOOK_OVERVIEW.md` | `a3099731b225ac92eef5f852cbcc2d90d0a48cc6386b81f284cfdc7391a6a433` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/DIGEST.md` | `77b26d56aa50b2b1f60cd46e27b6169c3b2a88e513853546d5b2a7a17264719f` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/GLOSSARY.md` | `d77e555027eff3032ca9dc17e513c51f6817487660c0a27d862213b4ea943bb9` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/INDEX.md` | `068522125e6a2770dbaecf8c4cddc2d9e0e05c551d2da51f96cb650096b2f097` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/PIPELINE_STATE.md` | `85dc4e31a6da35845839994de00cd60fe94c2e7278f76a5486d063551c5a83ea` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/REVIEW_REQUEST.md` | `7cd74127a6277543ceef8bae0ffedebc4231998a212caf974f9a27e824e631ec` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/candidates/cases.md` | `c0f62cf175edce0d5d5e0fa6d301dc1159e7177d449df3fe0471872baadbcf77` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/candidates/counter-examples.md` | `67d353d0f6a033d1ecb3f37cf9c77e7de645f74df7502b7683d2f457595f9b59` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/candidates/framework.md` | `04b00912b2ca695fdbfc0c0a4703da946928558fbc795a6943fdef59bab5a314` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/candidates/principles.md` | `4dd7a18cba4ade1dea56f7ed6635ef85347d3f48c69a4ac57ed4182baaf93983` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/food-medicinal-evidence-gate/SKILL.md` | `08e3a80c521d5eaf5336d1e7ee292647f83c329bdb89b13a131848d3733055fa` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/food-medicinal-evidence-gate/test-prompts.json` | `a7585d32e5d183a5e3da5cd7ade099919e5cee51062e57b541799fe18194a2af` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/food-medicinal-evidence-gate/test-results.md` | `1b254ed2e9dd8966bd020f646398c96cc23c15902e065669b0f62bb233bb951b` |
| `knowledge/inbox/candidates/books/nhc-food-medicinal-catalog-management-2021/verified.md` | `fe486c0779d9fabc4799b9f6818b9cf0d3253deb79641f17ba90703ac6bbc7a5` |
| `knowledge/inbox/official/nhc-food-medicinal-catalog-management-2021.md` | `7bb34fefe5cabb6bfad02a45f91b0c7f907a2c68775e2e5277aab3a2d2170ac8` |

## 成果候选

生产 6 条及测试库 10 条均未通过，e2e 0；本轮生成摘要 0。运营/隐私审核人需先审核生产候选，后续仅保留来源 ID、知识版本与脱敏摘要。

## 冲突与缺口

1. **已隔离，待人工审核**：旧 85 张未签名卡未进入当前编译产物。只有决定、审核人、审核时间与证据完整的卡才能重新编译；空快照不代表 106 条已审核或驳回。
2. **P0，来源不可复核未解除**：6 条远程来源只有 URL，没有不可变快照与 SHA-256。
3. **P0，登记信源哈希漂移未解除**：`src-seed-knowledge` 登记哈希与当前 `seed.py` 不一致，不得静默覆盖登记基线。
4. **P0/P1，既有公开内容风险未解除**：英文卡仍是 `pending_review/internal_audit_only` 却存在公开端点；防城港、桂林、玉林 JSON 仍有“根据症状判断体质并推荐调理方向”表述；`town_scene_contents.py` 仍默认写入 `status=2`。
5. **P1，水印与版权隔离不完整**：四城 WebP 未发现代码引用，但带水印文件仍位于 `public/`，可能被直接访问。
6. **P1，派生链登记缺口未解除**：目录 JSON、药典核验 JSON 和空卡片快照尚未完整登记新版本、哈希与派生关系。
7. **P2，页面规范缺口未解除**：5 个既有主题页缺完整 frontmatter；本轮不做无关格式修复。


8. **新增证据缺口**：官方 PDF 转换稿缺不可变原件与正式来源登记，候选 Skill 未完成独立压力测试，不安装或启用。

## Lint 结果

- 19 个既有来源；22 个本地登记对象中 21 个哈希匹配，src-seed-knowledge 漂移；6 个远程来源缺 SHA-256，未覆盖登记基线。
- 食药卡 schema 2.0、awaiting_human_review、0 cards；人工决定 reviews=[]、approved_count=0；未运行同步。
- 9 个定向 JSON 可解析；写入前 30 个 wiki Markdown 无断链，8 个主题均在 index；5 个既有主题缺 frontmatter。
- 价值门禁、目录结构、NPC 输出、投稿、审核权限、公共知识卡与 API：62 passed，81 条既有弃用警告。测试属于测试环境证据，不代表线上生效。
- 静态复核：三城症状判断体质文案仍存在，town_scene_contents.py 默认 status=2，town.py 仍有公开英文卡端点。
- 城市事实、节气、广告、地图来源文件的登记哈希无变化，沿用既有待审核缺口；本轮未重新核验远程事实、图片视觉水印或线上可达性。
- 新资料未写入健康资料或生成医疗结论；无新增图谱关系。历史报告过期日期保留，不自动续期或批准。

## 待审核人清单

- 来源/知识运营（优先）：取得新 PDF 不可变快照、SHA-256，回看页码与条款，核对版权，再完成正式 manifest 登记；同时处理既有 6 个远程来源、seed 漂移与派生链缺口。
- 专业审核人：复核新增候选的项目映射与安全边界，完成 106 条逐条审核。
- 独立测试审核人：执行候选包 6 条压力测试；当前不安装 Skill。
- 运营/隐私审核人：处理 6 条生产待审 NPC 成果。
- 管理员/版权负责人、城市内容与后端负责人：处理英文卡公开端点、水印资产、三城文案与默认批准状态。

## 验证范围与限制

只修改报告、索引和追加日志；未修改原始信源、manifest、生产代码或生产数据库，未自动批准、发布、push 或创建 PR。前端与发布未变更，未执行前端构建或回滚演练。整体保持 pending_review。

最终写入检查：31 个 wiki Markdown 无断链；git diff --check 通过。
