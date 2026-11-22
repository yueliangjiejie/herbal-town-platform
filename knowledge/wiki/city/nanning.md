---
knowledge_id: city-nanning
kind: city
status: pending_review
version: 2
source_ids: [src-town-scene-catalog, src-city-assets-nanning]
evidence_level: D
review_required: true
reviewed_by: null
reviewed_at: null
last_verified_at: 2026-11-21
next_review_at: 2026-12-21
---

# 南宁药膳小镇

状态：`pending_review`

## 当前范围

7 个点位、14 个学习场景（采集点）：本草书院（三街两巷、南宁孔庙）、药膳馆（五象湖、美丽南方）、百草园（广西药用植物园、青秀山）、药膳夜市（扬美古镇、大明山）、邕城本草食集（原"同仁药铺"）（南宁水街、建政路）、邕江水岸（邕江、民歌湖）、本草体验馆（原"经方医馆"）（广西民族博物馆、南宁园博园）。

数据文件：`ai-town/public/canvas-town/cities/nanning.json`（21647B；另有 `nanning.png`、`nanning_ticket.png`）。

## 渲染路径与线上实测（2026-11-21）

- 线上接口 `/api/town/content/nanning` 实测返回 `items: []`、`total: 0`，故前端走 **JSON 兜底路径**。
- 兜底路径把 `s.at` 显示在「食材 / 来源」下、`s.bt` 显示在「做法与边界」下，而 14 个场景均无食材与做法字段，形成**标签错位**（详见打磨清单 §三 B1）。
- 登录工具入口挂在「广西民族博物馆·壮乡食养馆」场景（`clinic: true`，标签「进入经方医馆」），建议改为页脚固定入口（§三 B4）。
- 兜底路径的字段标签写死在 `engine.js`，需按路径切换（§三 B1）。

## 打磨状态

- 打磨清单：[docs/南宁城市打磨清单-20261121.md](../../../docs/南宁城市打磨清单-20261121.md)
- 改写候选稿（未覆盖生产数据）：[inbox/2026-11-21-nanning-scenes-polish-candidate.json](../inbox/2026-11-21-nanning-scenes-polish-candidate.json)
- 待办：B1 引擎标签修正、B2 信源核验（14 处"上级单位名义"目前均无登记来源佐证）、B3 点位改名、B4 登录入口迁移、D1 票根同图、D3 空水域数组。

## 内容边界

采集点内容以地方饮食文化、食材识别、制作记录和节气观察为主；不得把"药膳"写成治疗方案。每个点位要有独立地标事实来源、药膳来源和安全提示。

现况：14 条场景文案**无功效表述**（已按词表检索复核），其中 7 条含否定式免责句，可作三城改写模板。但仍有"药茶""药铺""经方医馆"等带医疗暗示的字样，以及 14 处信源名未登记的问题。

## 地图门禁

南宁地图的最终地图、碰撞网格、出生点、NPC 和采集点必须使用同一版本；所有点位都必须通过 BFS/A* 可达性和非水域检查。带水印或版权未核验的图片不能进入生产资源目录。

待核：`nanning.json` 的 `waters` 为空数组，而场景含邕江与民歌湖——水域图层是否需在数据侧定义待确认。

## 来源

- `src-town-scene-catalog`
- `src-city-assets-nanning`

## 相关

- [guangxi-four-cities](guangxi-four-cities.md)
- [guangxi-inventory](guangxi-inventory.md)（Phase 0 四城盘点与疗效表述清单）
- [docs/案例拆解-三个参照对象-20261121.md](../../../docs/案例拆解-三个参照对象-20261121.md)

## 待办

- 14 处 `at` 补登记来源（URL + 抓取日期 + 哈希）或按"待核验"展示；
- 点位改名（yaopu→邕城本草食集、jyiguan→本草体验馆）与引擎标签修正；
- 明信片票根单独制图（现 `nanning.png` 与 `nanning_ticket.png` 哈希相同）；
- 14 个场景改写经老中医复核后应用候选稿；
- 登录工具入口迁移为页脚固定入口。
