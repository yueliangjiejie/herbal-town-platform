# 本草纲目药膳小镇微信小程序

原生微信小程序工程，AppID 为 `wx5e9654829cb566e8`。当前版本以“离线文化学习 + 生产域名实时小镇”为边界，可直接导入微信开发者工具。

## 当前版本包含什么

- 首页主按钮直接在小程序内打开实时小镇，不再把“复制网页链接”作为主流程；网页地址仅在加载失败时兜底。
- 5 张已公开中文学习卡可在小程序内直接阅读；卡片支持转发、朋友圈分享和右上角复制小程序链接。
- 106 条食药物质目录均可搜索和分页浏览。当前 85 条仅完成来源匹配、缺少人工发布记录，21 条名称或形态仍需重点复核，因此都只显示审核状态，不进入 NPC 或公开正文。
- NPC 只检索公开卡片；无已审核依据时明确降级，不用模型常识补全。
- 英文 TCM Study Cards 为离线文化学习内容。
- 经方医馆页只做医疗边界与就医分流说明，不提供诊断、处方、剂量或疗效承诺。

## 实时小镇与域名

实时小镇加载：`https://healgardens.com/town/canvas-town/`。

正式版要在微信公众平台配置 `healgardens.com` 为业务域名。开发者工具里关闭域名校验只能用于开发，不能解决正式版 WebView 限制；CloudBase 测试域名也不应作为生产入口。

## 导入与自检

1. 在微信开发者工具中导入本目录 `miniprogram/`。
2. 保持“校验合法域名”开启后编译。
3. 在仓库根目录执行：

   ```bash
   node miniprogram/scripts/test-release.mjs
   ```

4. 体验版真机检查：首页直达小镇、知识馆搜索“人参/桂圆/姜”、卡片详情、NPC 无命中降级、转发封面、朋友圈分享、右上角复制小程序链接、WebView 加载失败兜底。

## 内容发布门禁

目录派生卡必须同时具备 `review_status: approved`、`reviewed_by` 和 `reviewed_at` 才能合并到公开知识卡。同步脚本不会把仅由脚本标记为 `approved` 的内容直接发布。

```bash
node miniprogram/scripts/sync-food-medicinal-catalog.mjs
node miniprogram/scripts/sync-food-medicinal-cards.mjs
node miniprogram/scripts/test-release.mjs
```

小程序包不包含 AppSecret、代码上传密钥、JWT 密钥或模型 API Key。
