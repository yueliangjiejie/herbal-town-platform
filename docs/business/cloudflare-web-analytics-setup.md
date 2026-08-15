# Cloudflare Web Analytics 接入与验收

## 方案

`healgardens.com` 已经由 Cloudflare 代理，本项目选择 Cloudflare Web Analytics 自动注入。不在 React 首页和静态漫游页分别注入 Beacon，避免重复计数。

## 当前状态

2026-08-15 已在 Cloudflare 后台复核到真实数据，状态为 `verified`。过去 24 小时快照：

- 访问：15。
- 页面浏览：22。
- LCP P75：4,420 ms；29% 样本为“差”。
- INP：100% 样本为“好”。
- CLS：31% 样本为“差”；`section.food-memory-panel` 记录到 0.41 的布局偏移。

样本较小，只能用于发现性能风险，不能推断长期流量或转化率。

## 外部设置（已完成，保留作为运维清单）

1. 打开 Cloudflare Dashboard，选择 `healgardens.com`。
2. 进入 Web Analytics，启用站点分析与自动注入。
3. 不手工将 Beacon Token 写入仓库、聊天、服务器日志或 `.env`。
4. 保持其他分析工具关闭，避免口径重复。

## 隐私边界

- 分析用于页面访问、来源、地区和性能趋势，不上报 NPC 对话、症状、体质、问诊或其他健康文本。
- 如后续增加自定义事件，先通过数据最小化和隐私审查。
- 对外隐私说明应写明统计目的、数据范围、保留期和联系方式。

## 验收

1. 用无痕窗口访问 `/town/` 和 `/town/canvas-town/`。
2. 在浏览器 Network 中确认 Cloudflare Insights Beacon 请求成功，且每次页面访问只有一套分析请求。
3. 等待 Cloudflare 后台刷新，看到两个页面路径的访问记录。
4. 记录状态为 `verified`；若请求成功但后台尚未更新，记为 `waiting_platform_refresh`。

## 不验收为已完成的情况

- 只在 Cloudflare 后台创建了站点，没有生产网络请求。
- 页面中同时存在自动注入和手工 Beacon。
- 将 Cloudflare 后台截图中未刷新的空数据当作接入失败。
