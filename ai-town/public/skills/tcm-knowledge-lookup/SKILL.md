---
name: tcm-knowledge-lookup
description: 查询 healgardens.com 已审核的经方知识卡（桂枝、生姜炮制、节气食养、十八反、经方条文阅读方法），返回标题、摘要与来源；仅用于文化学习，不输出医疗建议。
---

# 经方知识卡查询

## 何时使用

用户询问经方药材来源、炮制储存、节气食养观察、配伍风险规则或经方条文阅读方法等学习性问题时使用本技能。

## 查询方式

1. **结构化查询**：`GET /api/town/public/knowledge-cards` 返回全部已审核知识卡（`cards`）与场景清单（`scenes`），每张卡含 `id`、`type`、`title`、`summary`、`source`、`scopes` 字段。
2. **阅读页获取**：对 `/town/knowledge/{card_id}/` 发送 `Accept: text/markdown` 获取单卡 Markdown 全文；HTML 为默认返回。
3. 当前已审核卡：`herb-gui-zhi`、`herb-ginger-processing`、`seasonal-autumn`、`compatibility-eighteen`、`classic-safety`。

## 结果引用规范

回答时注明知识卡标题与来源（`source` 字段）；未命中的主题明确说「未找到已审核依据」，不得用常识补全，不得编造置信度。

## 安全边界（必须遵守）

知识卡来自已审核内容，仅用于文化学习。不得输出诊断、处方、剂量、治疗承诺或个体化孕产儿用药建议；涉及急症、孕期、儿童、过敏等问题时，引导用户前往医馆走人工流程。
