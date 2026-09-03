# 本草纲目药膳小镇知识库

这是项目的知识库工作区，负责承接新增资料、编译结构化知识、记录来源和审核迭代。它不是个人健康档案，也不替代生产数据库的审核状态。

## 目录

```text
knowledge/
  inbox/       # 新资料临时收件箱；夜间 Agent 首先扫描这里
  inbox/generated/ # 已通过审核的 NPC 学习成果摘要，作为下一轮编译输入
  raw/         # 原始信源归档说明；原文/附件不可改写
  manifests/   # 来源登记、哈希、版权、版本和处理状态
  wiki/        # Agent 编译的可读知识页、索引、实体和冲突记录
```

## 与生产数据的关系

- `clinic/backend/app/data/` 和 `ai-town/public/canvas-town/cities/` 是当前运行时的规范化生产输入；未经审核不能直接公开。
- `knowledge/wiki/` 是可追溯的知识编译层；每页必须链接来源 ID，不得脱离来源独立扩写。
- `clinic` 数据库中的 `KnowledgeItem`、`ReviewTask`、`GraphRelation` 和小镇内容表是发布层；只有审核通过的版本才能进入公共 API、NPC 或图谱。
- 新文件先放 `knowledge/inbox/`，不要直接覆盖生产 JSON 或数据库记录。
- NPC 生成成果先保存在数据库候选表；只有运营审核通过后，夜间任务才可将脱敏摘要写入 `inbox/generated/`，不得写入原始提问或个人健康资料。
- 结构化前先做价值判断：重要概念、可复用方法、典型案例、常用工具或未来可用于写作/汇报/决策的内容才进入 wiki/数据库；其余内容只进入迭代日志，并写明“不结构化”的原因。
- 可执行判定函数位于 `knowledge/scripts/value_gate.py`，默认“一项命中即可结构化”；测试位于同目录的 `test_value_gate.py`。

## 每次迭代

1. 将新资料放入 `inbox/`，保留原始文件名。
2. 在 `manifests/sources.json` 登记来源、版本、哈希、版权和状态。
3. Agent 按根目录 `AGENTS.md` 编译 `wiki/`，更新索引与日志。
4. 运营人员、老中医或管理员审核后，才同步生产数据。

当前首批目录是对既有生产资料的登记和编译，不代表所有内容都已重新完成事实审核。

## 106 条食药物质发布边界

`knowledge/catalog/food_medicinal_materials_106_verification.json` 只记录自动匹配结果，其中的精确匹配不等于人工批准。管理员或老中医在 `/clinic/food-medicinal-reviews` 逐条审核，再点击“导出已批准快照”。导出文件经人工复核后替换：

```text
knowledge/catalog/food_medicinal_review_decisions.json
```

发布前显式执行：

```bash
python3 knowledge/scripts/build_food_medicinal_cards.py
node miniprogram/scripts/sync-food-medicinal-cards.mjs
node miniprogram/scripts/test-release.mjs
```

只有同时具备 `decision=approved`、`reviewed_by`、`reviewed_at` 和完整证据字段的记录才会生成公开卡。自动核验、导出和构建都不会自动提交、合并或部署。
