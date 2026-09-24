# 人工审核单：食药物质审核证据门候选 Skill

## 审核对象

- 官方资料转换草稿：[nhc-food-medicinal-catalog-management-2021.md](../../../official/nhc-food-medicinal-catalog-management-2021.md)
- 候选 Skill：[food-medicinal-evidence-gate/SKILL.md](food-medicinal-evidence-gate/SKILL.md)
- 测试用例：[food-medicinal-evidence-gate/test-prompts.json](food-medicinal-evidence-gate/test-prompts.json)
- 三重验证：[verified.md](verified.md)

## 审核角色

- 来源/知识运营人员：核对来源、页码、字段映射和项目审核流程。
- 中医或药典专业审核人：确认没有把目录管理规则改写成疗效、诊断、处方或剂量结论。
- 管理员/发布负责人：确认状态、权限、安装位置和回滚边界。

## 阻断项

- [ ] 官方 PDF 已取得本地不可变快照并计算 SHA-256。
- [ ] `knowledge/manifests/sources.json` 已登记正式 `source_id`、版本、哈希、版权和公开范围。
- [ ] 草稿页码、条款、数字和链接已逐页回看原 PDF。
- [ ] 候选 Skill 的 R/I/A1/A2/E/B 六段完整且没有超出来源。
- [ ] 6 条测试用例已由独立审核人执行，失败项已回炉。
- [ ] 已确认候选 Skill 只做审核门禁，不生成医疗结论。
- [ ] 已确认不得将候选 Skill 自动复制到全局目录或同步到 NPC。

## 人工结论

- 审核状态：`pending_review`
- 审核人：待填写
- 审核时间：待填写
- 审核意见：待填写
- 是否允许进入下一轮压力测试：待填写
- 是否允许安装候选 Skill：否（需另行明确批准）
- 是否允许同步知识卡/NPC：否（需先完成 106 条逐条人工审核）

## 审核完成后的下一步

只有当阻断项全部勾选且审核人明确批准后，才能另行执行：

1. 将正式来源快照纳入 manifest。
2. 运行候选 Skill 的独立压力测试。
3. 决定是否安装到项目级 Skill 目录；不直接进入公开 NPC。
4. 对具体知识卡逐条完成 `pending_review → approved`，再执行生成和同步脚本。
