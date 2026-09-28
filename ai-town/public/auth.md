# auth.md

本草纲目数智中医（HealGardens，healgardens.com）的 Agent 认证与注册说明。本服务不提供标准 OAuth 授权服务器；机器可读的发现文档发布于 `/.well-known/oauth-protected-resource` 与 `/.well-known/oauth-authorization-server`（声明为资源 owner 密码换 token 的 ROPC 风格端点），本文档说明实际请求格式，是 Agent 接入的权威来源。

## 面向的 Agent 角色

- **匿名只读 Agent**：代替访客阅读公开的文化学习内容（城市药膳页、知识卡、公开药膳记忆、API 目录）。无需任何凭证。
- **注册用户 Agent**：代替已注册学习者调用需登录的接口（提交药膳记忆、季节挑战意向登记、查看个人资料）。凭证由本站直接签发。

## 匿名访问（无需凭证）

以下资源可匿名读取，请附带常规 `User-Agent` 与合理请求频率：

- `GET /.well-known/api-catalog` — API 目录（RFC 9727）
- `GET /api/openapi.json` — OpenAPI 3.1 规范
- `GET /api/docs` — 交互式文档
- `GET /health` — 服务健康状态
- `GET /api/town/public/city-assets` — 公开城市资产结构预览
- `GET /api/town/public/knowledge-cards` — 已审核知识卡
- `GET /api/town/food-memories/published` — 已公示药膳记忆

```json
{
  "identity_types_supported": ["anonymous"],
  "anonymous": {
    "credential_types_supported": ["none"],
    "claim_uri": "https://healgardens.com/auth.md#匿名访问"
  }
}
```

## 注册与凭证获取

认证方式为**用户名 + 密码 → JWT Bearer Token**（自托管签发，有效期 24 小时，无刷新令牌；过期后重新登录）。

```json
{
  "agent_auth": {
    "skill": "https://healgardens.com/auth.md",
    "register_uri": "https://healgardens.com/api/auth/register",
    "registration_methods": [
      {
        "method": "username-password",
        "endpoint": "https://healgardens.com/api/auth/register",
        "request_format": "application/json",
        "fields": ["username", "password", "real_name"],
        "response": "data.token 为 JWT Bearer 凭证，24 小时有效"
      }
    ]
  }
}
```

### 注册（开户）

`POST /api/auth/register`

```json
{ "username": "agent-example", "password": "至少6位", "real_name": "示例操作者" }
```

- `username` 3–64 字符，全站唯一；`password` 6–72 位；`real_name` 1–64 字符
- 成功返回 `200`，`data.token` 即访问凭证；用户名冲突返回 `409`
- 注册即视为普通用户（`role=user`），不会获得管理、医生或运营权限

### 登录（既有账号换取凭证）

`POST /api/auth/login`，请求体 `{"username": "...", "password": "..."}`，成功返回 `200` 与 `data.token`；失败返回 `401`。

### 凭证使用

```
Authorization: Bearer <token>
GET /api/auth/me
```

- Token 为 JWT，默认 24 小时有效；请勿在 URL、日志或前端存储中暴露
- 凭证仅代表注册用户本人；管理类端点需要 `admin/doctor/operator` 角色，Agent 不应尝试提权

## 使用边界（重要）

本服务用于**中医文化与药膳知识学习**。Agent 不得将接口输出用于诊断、处方、剂量建议或个体化医疗决策；涉及健康问询应引导用户前往医馆前端走人工流程。详情见 `/api/openapi.json` 的接口描述与站点安全声明。

## 变更与联系方式

认证方式变更会同步更新本文件与 `/api/openapi.json`。发现凭证滥用请通过站点页面公示的运营渠道反馈。
