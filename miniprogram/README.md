# 本草纲目药膳小镇微信小程序

这是可导入微信开发者工具的原生小程序 MVP，AppID 已配置为 `wx5e9654829cb566e8`。

## 导入与运行

1. 安装微信开发者工具。
2. 导入本目录 `miniprogram/`，选择小程序项目并使用截图中的 AppID。
3. 在 `config.js` 中将 `apiBaseUrl`、`clinicUrl` 改为已备案的 HTTPS 地址；当前默认使用 `https://healgardens.com` 的同域 `/api` 代理。
4. 在小程序后台配置以下合法域名：
   - request：`healgardens.com`
   - download/upload：按实际文件服务配置
   - socket：实时 Convex 服务的 WSS 域名
   - business：医馆 WebView 使用的域名
5. 使用开发者工具真机预览，确认公开知识卡、登录、NPC 知识检索、医馆入口和学习记录。

## 当前能力

- 首页引导与本草药膳小镇入口
- 游客可浏览 `/api/town/public/knowledge-cards` 返回的已审核知识卡
- 六位 NPC 展示和已审核知识检索
- 英文 TCM 学习卡 WebView 入口（`https://healgardens.com/tcm/`）
- 风险问题由后端安全规则分流至经方医馆
- 登录/注册与学习记录
- 医馆 WebView 入口
- 小程序进入完整漫游记 WebView，并通过一次性票据复用网页版登录身份

## 分阶段后端方案

当前小程序采用“FastAPI 主后端 + CloudBase AI 可选”的过渡架构：

1. 第一阶段：FastAPI、前端静态资源和 Caddy 部署到一台公网服务器；`apiBaseUrl` 指向主域名，登录、审核知识和学习记录继续走现有 API。小程序进入小镇时打开同一套 `/town/canvas-town/` 网页资源。
2. 第二阶段：在 `config.js` 填入 CloudBase 环境 ID，并在 CloudBase 控制台关联 AppID、开通 AI+。NPC 检索仍先从 FastAPI 获取已审核知识卡，只有通过风险预检后才调用 CloudBase AI 生成学习型回复；CloudBase 不可用时保留审核卡片结果。
3. 第三阶段：再把登录、知识检索和学习记录逐项迁移到云函数/云数据库，完成一项验收一项，不与现有 JWT 数据直接混用。

示例（不要把环境 ID、密钥写入公共仓库）：

```js
cloudEnvId: '你的 CloudBase 环境 ID',
cloudAiModel: 'hy3'
```

`cloudEnvId` 为空时，CloudBase AI 不启用；这正是本机开发和服务器过渡期的默认状态。

## 提审前必须完成

- 公网 FastAPI 已部署并使用 HTTPS
- 小程序后台已配置合法域名，且证书链完整
- 医馆 WebView 域名已加入业务域名并完成校验文件配置
- 英文 TCM 学习卡 WebView 使用的 `healgardens.com` 已加入业务域名
- 用户隐私保护指引已填写：账号、学习记录、设备日志和必要网络信息
- 用户协议、隐私政策、AI 生成内容提示和医疗学习边界文案已上线
- 文字与图片内容安全检测、投诉和人工复核流程已启用
- 真机验证断网、超时、重复提交和游客模式

### 服务器最小验收

在服务器上先启动 FastAPI，再启动 Caddy。公网检查应满足：

```bash
curl -i http://127.0.0.1:8000/health
curl -i https://healgardens.com/health
curl -i https://healgardens.com/api/town/npcs
```

`/health` 应为 `200`；未登录访问 `/api/town/npcs` 返回 `401` 也表示代理路由已打通。

## 重要边界

小程序包不包含 AppSecret、上传密钥、JWT 密钥或模型密钥。`qwen2.5:7b` 仍是服务端模型选项，不能从小程序端直接访问开发者电脑上的 Ollama。
