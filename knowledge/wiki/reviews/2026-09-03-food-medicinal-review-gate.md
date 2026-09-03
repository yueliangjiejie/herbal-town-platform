---
knowledge_id: review-food-medicinal-gate-2026-09-03
kind: review
status: pending_review
version: 1
source_ids:
  - src-food-drug-materials-nhc-2002
  - src-food-medicinal-materials-nhc-2019-6
  - src-food-medicinal-materials-nhc-2023-9
  - src-food-medicinal-materials-nhc-2024-4
  - src-chinese-pharmacopoeia-official-site
evidence_level: A
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-09-03
next_review_at: 2026-09-10
---

# 106 条食药物质人工审核与发布门禁验收

## 本次范围

- 将自动匹配状态与人工审核状态拆开：85 条为 `exact_match` 候选，21 条为 `needs_human_review`，106 条人工状态均为 `pending_review`。
- 人工审核台要求管理员或老中医补齐药典名称、来源链接、版本、基原、部位、形态、食品范围、审核意见、审核人和审核时间。
- 只有完整的人工批准快照才能编译公开卡；当前批准快照、网页/NPC 派生卡和小程序派生卡均为 0 条。
- 小程序仍保留 106 条目录名称与别名用于查找，但不向用户展示内部审核状态，也不把目录候选当作知识答案。

## 验证证据

- 知识与审核门禁专项测试：18 passed；语义修正后的关键回归连续运行两次，均为 14 passed。
- Clinic 后端测试：110 passed；跨端 E2E：25 passed。
- Clinic 前端生产构建成功；构建产物引用检查通过。
- 小程序发布检查通过：106 条目录、21 条重点核验候选、5 张既有基础学习卡、0 张未签名派生卡。
- P0 验收：37/37 passed；JSON、Markdown 链接、孤儿页和 `git diff --check` 通过。

## 未完成的人工工作

- 本次没有代替运营人员、老中医或管理员批准任何条目，也没有重新抓取或保存药典平台的不可变全文快照。
- 106 条仍需在审核台逐条核对；21 条别名、部位或形态不明确的条目应优先处理。
- 远程来源快照、`src-seed-knowledge` 哈希漂移、英文卡公开边界、城市素材版权/水印和默认 `status=2` 等既有问题不在本次代码 PR 中解决。

## 发布结论

代码可以进入 PR；知识内容仍保持 `pending_review`。在人工批准快照为空时，构建和同步必须持续产出 0 张新增公开卡。
