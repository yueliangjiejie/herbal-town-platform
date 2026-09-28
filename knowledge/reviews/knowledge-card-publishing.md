# 知识卡审核与发布

本流程不把自动目录匹配、代码作者或候选来源描述视为医学审核。只有医师或管理员实际完成逐条核验并留下签核记录，卡片才进入 API 与静态页。

## 106 条食药物质

1. 登录管理后台的“106 条食药物质”审核台。逐条检查药典正式名称、药典条目链接与版本、基原、药用/可食部位、形态边界、食品范围和审核意见。没有直接匹配时保留待审或驳回，不按名称相似自动批准。
2. 医师/管理员从审核台导出“完整审核快照”，保存为 `knowledge/catalog/food_medicinal_review_decisions.json`。快照应包含 106 个唯一目录 ID，分别保留 `approved`、`in_review`、`rejected`；导出不代表发布。
3. 执行 `python3 knowledge/scripts/build_food_medicinal_cards.py`。脚本校验快照覆盖完整、批准记录的必填证据、审核时间及药典官方链接，只将有效批准子集编译为 `clinic/backend/app/data/food_medicinal_cards.json`。

## 五张内置候选卡

1. 对照 `clinic/backend/app/data/town_builtin_knowledge_candidates.json` 中的每条主张，打开对应来源并补足具体页码/条目、准确链接、适用条件和限制。当前五张卡的 `evidence_complete` 都是 `false`，尤其桂枝、姜的药典词条尚缺具体条目证据；不能直接批准。
2. 医师/管理员逐条编辑 `clinic/backend/app/data/town_builtin_knowledge_reviews.json` 的新版本记录。结论为 `approved` 时必须填写角色、姓名、时间、审核意见、当前候选内容 SHA-256，并逐项列全 `confirmed_claim_ids`；证据不足则维持 `in_review` 或记录 `rejected`。每次复审追加递增 `review_version`，不覆盖旧版本。
3. 执行 `python3 knowledge/scripts/build_town_builtin_knowledge_cards.py`。构建器会重新计算候选哈希，拒绝过期签核、缺少来源/主张、无效链接或不完整审核记录。

## 构建与放行

合并审核快照前，运行食药目录与内置卡编译器、相关 pytest 和 `cd ai-town && npm run test:knowledge-pages`。`deployment/build-production.sh` 会重新编译两份共享快照；生产静态页生成器还必须连通 `CITY_PAGES_API`，并至少找到一张字段完整的已签核卡。任一条件不满足时停止生产构建。开发构建可输出 0 张卡并说明原因。

每批只纳入本批实际通过的卡，检查静态页数量、卡片 ID、来源、版本、审核人、审核时间和互链后再走正式部署。不得用生产 API 的旧响应覆盖仓库中的签核快照。
