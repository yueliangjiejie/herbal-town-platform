---
knowledge_id: city-guangxi-four-cities
kind: city
status: pending_review
version: 2
source_ids: [src-city-assets-nanning, src-city-assets-fangchenggang, src-city-assets-guilin, src-city-assets-yulin, src-ai-town-runtime-nanning, src-ai-town-runtime-fangchenggang, src-ai-town-runtime-guilin, src-ai-town-runtime-yulin]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-08-12
next_review_at: 2026-09-12
---

# 广西四城资产

首批重点城市：南宁、防城港、桂林、玉林。

四城 JSON 已有结构化地图和城市标签，但当前来源、版权、水印、事实和运营状态仍需分别核验。城市新增流程使用 `.agents/skills/build-herbal-town/SKILL.md`，不要复制南宁坐标或旧地图缓存作为其他城市的默认值。

## 2026-08-12 运行时审查主张

- 四城运行时 JSON 与 PNG 已登记内容哈希，但仅能作为内部审查候选，不能因其位于 `public/` 目录就视为已批准发布。（来源：`src-ai-town-runtime-*`；证据 D；适用于当前 `git-60ff6d7a` 内容包；限制：未取得版权、水印和事实审核记录。）
- 防城港、桂林、玉林运行时文案包含“补肾益精”“健脾益气”“温阳补肾”等疗效性表述，当前没有逐条原始来源和老中医复核，不得进入公共 NPC 或知识图谱。（来源：`src-ai-town-runtime-fangchenggang`、`src-ai-town-runtime-guilin`、`src-ai-town-runtime-yulin`；证据 D；适用于当前文案；限制：本轮只记录风险，未修改生产文案。）
- 南宁运行时的 `nanning.png` 与 `nanning_ticket.png` SHA-256 相同，表明票根底图当前是同一份二进制内容，并不证明授权或无水印。（来源：`src-ai-town-runtime-nanning`；证据 D；适用于本轮哈希；限制：仍需人工视觉和权利复核。）

## 来源

- `src-city-assets-nanning`
- `src-city-assets-fangchenggang`
- `src-city-assets-guilin`
- `src-city-assets-yulin`
- `src-ai-town-runtime-nanning`
- `src-ai-town-runtime-fangchenggang`
- `src-ai-town-runtime-guilin`
- `src-ai-town-runtime-yulin`

## 相关

- [guangxi-inventory](guangxi-inventory.md) —— Phase 0 广西资源盘点：四城资产总览、疗效表述待改写清单、南宁合规模板与版权缺口
