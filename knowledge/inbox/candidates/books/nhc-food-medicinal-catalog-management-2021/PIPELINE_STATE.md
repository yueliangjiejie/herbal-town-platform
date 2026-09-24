# Cangjie Pipeline State

- source: 国家卫生健康委《按照传统既是食品又是中药材的物质目录管理规定》
- source_url: https://www.nhc.gov.cn/bgt/201811pvb/202202/a70b2c3ca6734236a2c5ef8ca5221e38/files/1733795737474_31402.pdf
- source_id: pending_raw_snapshot_nhc_food_medicinal_catalog_2021
- scope: 只蒸馏“资料审核与发布门禁”方法，不蒸馏医学功效或个体化建议
- storage_boundary: project-internal candidate; never public API/NPC/miniprogram
- review_status: pending_review

## 阶段状态

- [x] Stage 0 Adler：结构、规则、批判和项目应用范围
- [x] Stage 1：框架、原则、案例、反例、术语候选
- [x] Stage 1.5：V1 跨段佐证、V2 预测力、V3 独特性
- [x] Stage 2：生成 1 个候选 Skill 草稿
- [x] Stage 3：候选 Skill 关系索引与术语表
- [ ] Stage 4：独立压力测试；当前仅完成测试用例设计
- [ ] Stage 5：安装/启用；明确禁止，须人工审核后另行决定

## 当前决策

本次允许生成候选 Skill 文件，但不允许将其复制到全局 Skill 目录，不允许改变知识卡、数据库、NPC 或公开 API。原始 PDF 尚未形成本地不可变快照，因此候选只能保持 `pending_review`。
