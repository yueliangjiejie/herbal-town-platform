# SEO 与冷启动方案

目标市场已确认为中国大陆中文用户。首批关键词、内容与渠道均以简体中文为准，不直接套用 ShipSolo 默认的美国/英文市场设定。

## SEO 页面矩阵

| URL | 搜索意图 | 索引 | 主关键词 | 状态 |
| --- | --- | --- | --- | --- |
| `/town/` | 了解并进入本草药膳小镇 | index | 本草药膳小镇、药膳文化 | 元数据已补，待部署 |
| `/town/canvas-town/` | 漫游南宁药膳像素地图 | index | 南宁药膳、像素小镇 | 元数据已补，待部署 |
| `/clinic/*` | 登录后学习工具 | noindex | 不作 SEO 着陆页 | 已加 noindex，待部署 |
| `/api/*`、`/uploads/*` | 非搜索页 | disallow | 无 | robots 已补，待部署 |

## 技术验收

- [ ] `https://healgardens.com/sitemap.xml` 返回 200 XML。
- [ ] `/town/` 与 `/town/canvas-town/` 的 canonical 均指向自身绝对 URL。
- [ ] 首页存在唯一 title、description、H1 和 WebApplication JSON-LD。
- [ ] 医馆登录/应用页不进 sitemap，并含 `noindex,nofollow`。
- [ ] 将 sitemap 提交 GSC 和 Bing Webmaster Tools，记录站点所有权验证。
- [ ] Cloudflare 托管 robots 与仓库 robots 一致，且保留 sitemap 指令。

## 内容扩展顺序

1. 先做 4 个真实城市展示页，每页必须有经过审核的地标、药膳、来源和更新日期。
2. 再做“城市 + 药膳”和“节气 + 食俗”主题页；不用未审核的 AI 文字批量造页。
3. 每个页面必须有独立价值，不只是换城市名的模板。

## 冷启动素材包（草案，未发布）

- 一句话：“在像素小镇里逛地标、学本草，收集有来源的广西药膳文化。”
- 首批渠道：自有微信内容、小红书图文/视频、广西文旅/药膳领域合作方。不在首周同时铺所有平台。
- 首发素材：30 秒漫游录屏、4 张城市地图/任务截图、1 张数据来源与安全边界图、创始人说明、FAQ。
- 发布闸门：只有城市素材的版权、地标事实、药膳信源和生产功能复验通过后才发布。

## UTM 口径

`utm_source` 记平台，`utm_medium` 记内容形式，`utm_campaign=launch_2026q3`，`utm_content` 记素材版本。

| 渠道 | 示例 |
| --- | --- |
| 微信图文 | `?utm_source=wechat&utm_medium=article&utm_campaign=launch_2026q3&utm_content=origin_story_v1` |
| 小红书短视频 | `?utm_source=xiaohongshu&utm_medium=video&utm_campaign=launch_2026q3&utm_content=nanning_walk_v1` |
| 合作方 | `?utm_source=partner_name&utm_medium=referral&utm_campaign=launch_2026q3&utm_content=city_card_v1` |
