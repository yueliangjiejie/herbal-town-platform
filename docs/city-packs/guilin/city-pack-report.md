# 桂林药膳小镇资料包报告

## 1. 状态
- `city_id=guilin`；版本：2026-10-13；状态：`pending_review`，**非已开放城市**。用户后续明确要求每座对外展示的城市必须同时具备地图、行走、网格、采集和内容审核，因此此前的“只看图”公开入口撤下。项目负责人选定的第一版原图仍保留，未替换。

## 2. 内容规模
- 未发布候选：6 个区域、12 个学习点、6 位 NPC 的坐标与角色，及 [12 点内容审核队列](content-review-queue.md)；公开且已审核的桂林采集点、城市知识卡、节气任务、图谱关系均为 0。候选学习点只记录观察或待核对主题，不含疗效、配方或剂量主张；公开收录仍必须来自服务端已审核内容。

## 3. 资产与地图
- 用户选定图库原图：`knowledge/raw/attachments/city-map-candidates-2026-10-11/guilin-elephant-trunk-user-selected-first.png`，1517×1037，SHA-256 `a08bd792a7bc338565c2ec8f4e9ad96cb8ec15f98e7fbea02fbac24d39d3edee`。不是仓库旧图 `guilin.png` 或第二版候选；差异不是简单尺寸问题。
- 压缩派生图保存在不进入网站构建的 `ai-town/assets/candidates/guilin-elephant-trunk-selected.webp`，SHA-256 `e2bdc089a10f399e97b9acffae019648827e07d3419831f56601c80231e673d4`。其生成和选图记录见 [素材 manifest](../../../knowledge/raw/manifests/city-map-candidates-2026-10-11.json)。注意：若提交到公开 Git 仓库，源码中的原图和派生图仍可被查看；“不进入网站构建”不是私密存储。未使用官方网页图片，也不宣称这幅画面是真实景区地形。
- 依据最终画面人工标定 [道路中心线](paths.candidate.json)，编译为 16px、95×65 的 [碰撞网格候选](guilin.compiled.candidate.json)；水面、建筑和山体不以“全图可走”绕过。6 位 NPC 与 12 个点均从出生点 BFS 可达。桥面初版曾误放到水面，已根据本地游戏画面上移，并实测方向键沿桥行走。

## 4. 信源与冲突
- [文化和旅游部象山景区资料](https://sjfw.mct.gov.cn/site/dataservice/culdetails?curId=10&id=35020)支持地标名称与景区归属；[广西教育厅质量报告](https://jyt.gxzf.gov.cn/zfxxgk/fdzdgknr/qtndbg/zyjyjl/P020240313564049011523.pdf)及[广西卫健委发布会](https://wsjkw.gxzf.gov.cn/hdjl_49617/hdjlxwfb/zzqxwfb/t27067348.shtml)只是米粉、油茶文化的待核线索。逐条定位、网页/PDF 快照哈希和版权范围待补，见 [来源候选清单](sources.candidate.json)。彩图仅能支持“画中可见什么”，不能证明现实地理、药性或疗效。

## 5. 审核记录
- 用户选定画面并要求完整城市体验，**尚未**取得运营、事实、版权、安全与管理员针对整套互动内容的签核。审查人、时间和版本不得由 Agent 代填。地图视觉初检无可见水印；这不等于法律权属确认。

## 6. 验收结果
- 已执行：候选图哈希/尺寸一致、95×65 网格、出生点、6 位 NPC 与 12 个点 BFS 可达；浏览器本地检查石桥人物不再站在水面，方向键行走步数变化；石桥点位可打开，但因无已审核正文“收进手账”禁用；390×844 浏览器视口可显示地图。Web 构建与南宁 38 项回归通过。
- 待执行：所有路径的人工逐段走查、移动端真机及两行顶部操作栏复测、NPC 内容范围、12 点的已审核正文/API 数据、官方来源原件哈希、版权/事实/安全签核、`verify-city-pack.py --release`、生产与线上回归。自动 BFS **不证明**视觉无穿模或内容已审核。

## 7. 发布边界
- 公开网页只保留已开放的南宁；桂林预览页和候选 WebP 不再进入网站构建，原图与完整候选包保留在源码工作区。不得把 `guilin.compiled.candidate.json` 复制到 `public/canvas-town/cities/`，不得把桂林加入 `publishedCities` 或设置 `public_ready`，直到本报告第 6 节全部完成并留下审核记录。旧线上预览地址需在部署后定向清理 CDN 缓存。

## 8. 下一步
- 运营逐点起草文化学习正文；事实审核人核对来源原件与位置；版权审核确认图库原图的游戏/分享使用范围；安全复核检查医疗与广告边界；管理员签核发布。之后依次验证 `--release`、构建、真机和生产，并记回滚版本。针对桂林发现的固定南宁网格、共用 NPC 和桥面错位，已回写通用 Skill 与验证工具，供下一城复用。
