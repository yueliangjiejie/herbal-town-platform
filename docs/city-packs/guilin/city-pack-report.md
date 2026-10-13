# 桂林药膳小镇资料包报告

## 1. 状态
- city_id: `guilin`；版本：2026-10-13 用户指定图库原图；城市游戏资料包状态：`draft`。视觉预览单独公开，互动漫游未开放；负责人：用户指定视觉图，游戏内容待指派。

## 2. 内容规模
- 本轮新增公开采集点、已核验事实、知识卡、NPC、节气任务、图谱节点/关系均为 0；旧 JSON 仅作非公开参考，不得当成已审核内容。

## 3. 资产与地图
- 原带水印地图和 JSON 已从 `ai-town/public` 移到 `knowledge/raw/attachments/city-maps-pending/`，原 PNG 哈希不变；初版候选 `guilin.png`（SHA-256 `c1fb58d90491e9dc6cb8a7f3174d7d3e220011143677506f385097da63d025d5`）仍保留为生成记录，但它并非用户本次附图。
- 根据桂林地标辨识需求，另存了含象鼻山意象、水月洞和漓江的第二版修订候选 `knowledge/raw/attachments/city-map-candidates-2026-10-11/guilin-elephant-trunk-v2.png`，SHA-256 `56beb7a55e38f06cad346b6eb64d551de7d4ea6011275a22b4913653e54cd397`；用户否决了过于刻意的第三版。此图是原创视觉演绎而非景区地形图。生成请求和迭代说明见 [候选 manifest](../../../knowledge/raw/manifests/city-map-candidates-2026-10-11.json)。
- 2026-10-13 用户附图澄清：“第一版”指图库文件 `exec-36ebbc56-0f08-41d4-acb1-ae4752509154.png`，已按原字节保存为 `guilin-elephant-trunk-user-selected-first.png`（SHA-256 `a08bd792a7bc338565c2ec8f4e9ad96cb8ec15f98e7fbea02fbac24d39d3edee`，1517×1037）。它与仓库旧版 `guilin.png` 以及 `guilin-elephant-trunk-v2.png` 均非同一文件，不能仅按文件名“第一版”选图。公开预览使用从该原图压缩得到的 WebP，SHA-256 `e2bdc089a10f399e97b9acffae019648827e07d3419831f56601c80231e673d4`。
- 用户明确要求公开此视觉图；网页只开放标注为数字绘制、非实景、非可玩地图的预览，不将其接入游戏 `cities/guilin.png`、城市 API、NPC、药膳知识或个人名片。原图与旧候选均保留内部证据。
- 选定图尺寸 1517×1037，与运行时 1216×832 不一致；碰撞网格、出生点、6 位 NPC 和全部采集点须重建并 BFS 验证，不可复用旧坐标。

## 4. 信源与冲突
- 桂林市商务局[官方提案答复](https://swj.guilin.gov.cn/zwgk/fdzdgknr/tzgg/t26889334.shtml)提及桂林山水、米粉与恭城油茶；文化和旅游部[象山景区资料](https://sjfw.mct.gov.cn/site/dataservice/culdetails?curId=10&id=35020)描述象鼻山临漓江、桃花江，形似饮水巨象且有水月洞。仅作视觉和内容线索；网页快照、版权和逐条事实核验尚缺，不形成药膳功效结论。

## 5. 审核记录
- 用户于 2026-10-13 明确指定图库原图并要求公开展示，作为本次视觉预览的选择与公开范围确认。画面无可见文字/水印或医疗宣称（视觉初检），生成来源为本项目 Codex 图库；没有引入文旅部图片。此记录不代表桂林游戏资料包的事实、地图版权、点位、药膳、内容安全和运营签核已全部完成。

## 6. 验收结果
- 公开构建继续阻断待审的 `canvas-town/cities/guilin.png` 与 JSON；只允许独立视觉预览页引用用户选定图片。地图网格、全点可达、真机漫游验收未做。

## 7. 发布边界
- 旧待审游戏静态地址继续为 404；视觉预览地址为 `/town/canvas-town/guilin-preview/`。不得误称“桂林互动漫游已开放”；NPC、公开名片及城市 API 仍不引用此候选图。

## 8. 下一步
- 先核实图形权利与城市事实，审定场景，再以最终选图重建 32px 坐标/网格并通过自动化与人工漫游；逐城签核后单独发布。
