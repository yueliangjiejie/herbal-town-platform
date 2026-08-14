# CloudBase 部署边界

## 可直接迁移的部分

### FastAPI

`clinic/backend/Dockerfile` 是 CloudBase 云托管容器入口。CloudBase 服务只需要暴露一个 HTTP 端口，运行时会注入 `PORT`；容器必须监听 `0.0.0.0:${PORT}`。

建议服务名：`herbal-town-api`。

生产环境必须通过环境变量设置：

```env
DATABASE_URL=mysql+pymysql://...
JWT_SECRET=<随机长密钥>
ENVIRONMENT=production
UPLOAD_DIR=/tmp/uploads
TOWN_FRONTEND_URL=https://<CloudBase自定义域名>
CLINIC_FRONTEND_URL=https://<CloudBase自定义域名>
CORS_ORIGINS=https://<CloudBase自定义域名>
```

不要把 SQLite 文件、上传文件或密钥当作容器本地持久数据。CloudBase 云托管是无状态容器服务，数据库和文件应迁移到托管数据库/云存储。

## 前端静态托管

运行：

```bash
VITE_CONVEX_URL=https://<Convex生产地址> ./deployment/build-cloudbase-static.sh
```

产物目录为 `.cloudbase-static`，在 CloudBase 静态网站托管中上传该目录，或使用：

```bash
tcb hosting deploy .cloudbase-static -e herbal-town-ai-d6gj6i1th9e7ceb01
```

## Convex 实时世界的硬门槛

当前自托管 Convex Compose 同时使用：

- `3210`：Convex 客户端 API/WebSocket；
- `3211`：Convex site/HTTP actions；
- 持久化 Docker volume：`/convex/data`。

CloudBase 云托管的一个服务只支持一个监听端口，且服务按无状态容器设计。因此不能把现有 `docker-compose.yml` 原样上传后就宣称实时世界迁移完成。

在上线 Convex 前必须完成并记录：

1. 用单端口网关把 3210 和 3211 的入口收敛到一个 CloudBase 服务端口；
2. 为 `/convex/data` 配置可靠持久化或迁移到受支持的外部数据库；
3. 验证 WebSocket `101`、世界初始化、cron 心跳、NPC 自动对话和真人移动；
4. 验证服务重启后世界、玩家、对话和坐标不丢失；
5. 将 `VITE_CONVEX_URL` 指向最终 HTTPS 地址后重新构建前端。

在以上门槛通过前，Convex 仍应保留在现有可验证环境，不把 CloudBase 的“容器启动成功”当成实时世界验收通过。
