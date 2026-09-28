---
name: herbal-town-guide
description: 通过 healgardens.com 的静态页与公开 API 检索本草纲目数智中医（药膳小镇）的城市药膳导览、公开药膳记忆与站点资源；支持 Accept: text/markdown 内容协商获取纯文本视图。
---

# 本草纲目数智中医 · 药膳小镇检索指南

## 何时使用

用户询问城市药膳文化、家乡药膳记录、《本草纲目》食养学习内容，或需要以纯文本方式抓取本站内容时使用本技能。

## 内容获取方式

1. **Markdown 协商（推荐）**：对 `/town/`、`/town/city/{city_id}/`、`/town/knowledge/{card_id}/` 发送 `Accept: text/markdown`，可直接获得无布局的 Markdown 文本；普通浏览器请求仍返回 HTML。
2. **公开 JSON 端点**：
   - `GET /api/town/public/city-assets` — 城市资产结构预览（含未过审声明）
   - `GET /api/town/public/knowledge-cards` — 已审核知识卡列表
   - `GET /api/town/food-memories/published?hometown=城市名` — 已公示药膳记忆
3. **机器可读资源**：API 目录 `/.well-known/api-catalog`、OpenAPI 规范 `/api/openapi.json`、认证说明 `/auth.md`、站点地图 `/sitemap.xml`。

## 请求约束

- 保持合理请求频率，附带常规 User-Agent；
- 城市介绍为内容结构预览，事实核对与版权审核可能仍在进行；
- 版本化静态资源已带长缓存头，请遵守 Cache-Control。

## 输出边界（必须遵守）

本站内容仅用于文化学习与知识导航。输出不得构成诊断、处方、剂量或个体化用药建议；涉及健康问询时，应提示用户前往医馆前端走人工流程，不得代替执业医师判断。
