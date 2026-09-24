# 生产交付清单：Web / Convex / Cloudflare / 微信小程序

> 版本：0.1 草案　> 适用分支：`main`　> 状态：待执行
>
> 本清单按“证据可核验、阻断项先行、密钥不进入正文”的原则编制。未勾选项不得宣称已上线或已完成验收。

## 1. 适用范围

- Web：`/town/` AI Town、`/clinic/` 经方医馆、`/api/` FastAPI。
- Convex：生产函数、默认世界初始化、NPC 对话链路和 WebSocket。
- Cloudflare：生产域名、缓存、安全策略；Workers 静态镜像仅作可选部署，不替代 Caddy 源站。
- 微信小程序：`miniprogram/` 原生工程、体验版真机验收、提审与发布。
- 不在本次范围：未审核食药物质卡、未完成版权/水印审核的城市素材、个人健康资料迁移。

## 2. 阻断项（Go / No-Go）

| ID | 阻断条件 | 责任角色 | 验收证据 | 状态 |
| --- | --- | --- | --- | --- |
| G-01 | CI 所有必需 job 通过，`all-pass` 为 success | 开发 | GitHub Actions run URL | 待确认 |
| G-02 | Web、Convex、Cloudflare 生产配置齐全，密钥只存在对应 Secret/服务器保险库 | 发布负责人 | 脱敏配置检查记录 | 待确认 |
| G-03 | `DEPLOY_SSH_KEY` 与 `DEPLOY_KNOWN_HOSTS` 已核验，禁止 workflow 盲目 `ssh-keyscan` | 运维 | GitHub Environment 配置截图/审计记录 | 待确认 |
| G-04 | Convex 函数部署成功，`init` 完成，默认世界状态正常 | Convex 负责人 | 部署日志、`defaultWorldStatus` 输出 | 待确认 |
| G-05 | 生产 Caddy 校验通过并原子切换版本；失败可恢复上一版本 | 运维 | `caddy validate`、版本目录和回滚记录 | 待确认 |
| G-06 | `/town/`、`/clinic/`、`/health`、静态资源和 WebSocket 通过公网验收 | 发布负责人 | `verify-deployment.sh` 输出 | 待确认 |
| G-07 | Cloudflare 清理旧缓存：`/town/city/*`、`/town/knowledge/*`、`/sitemap.xml` | Cloudflare 管理员 | Purge 操作记录及响应头复核 | 待确认 |
| G-08 | 小程序业务域名、备案、隐私指引和类目资质已在微信平台确认 | 小程序负责人 | 微信公众平台配置截图 | 待确认 |
| G-09 | 体验版 iPhone 与 Android 真机通过首页、实时小镇、知识卡、NPC 降级、分享和弱网验收 | 小程序负责人 | 真机录屏/验收表 | 待确认 |
| G-10 | 未经人工审核的知识卡、城市事实、版权/水印未审核素材不进入公开 API、NPC 或小程序正文 | 知识运营/管理员 | 审核快照、API 响应和发布前扫描 | 待确认 |

## 3. 交付清单

### 3.1 代码与版本

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| C-01 | 发布提交已合并到 `main`，记录 commit SHA | 开发 | GitHub commit URL | 是 | 待确认 |
| C-02 | 工作区无意外改动；用户保留的未提交改动与本次发布已分离 | 开发 | `git status --short`、变更清单 | 是 | 待确认 |
| C-03 | `git diff --check` 通过 | 开发 | 命令输出 | 是 | 待确认 |
| C-04 | 记录 Web、Convex、API、小程序四部分版本和回滚 commit | 发布负责人 | 发布记录 | 是 | 待确认 |

### 3.2 Web 构建与质量

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| W-01 | `VITE_CONVEX_URL`、Google 客户端 ID 等公开构建变量来自受控配置 | 前端/发布 | GitHub Variables 检查记录 | 是 | 待确认 |
| W-02 | `clinic/frontend` 安装依赖、构建和 dist 资源引用检查通过 | 前端 | CI `clinic-build` | 是 | 待确认 |
| W-03 | `ai-town` 单元测试与生产构建通过 | 前端/Convex | CI `town-build` | 是 | 待确认 |
| W-04 | `/town/` 不盲目缓存 SPA 入口；带 hash 资源按现有规则缓存 | 前端/Cloudflare | 响应头与 Cache Rule 截图 | 是 | 待确认 |
| W-05 | Web 首页可见实时小镇入口，连接失败有明确提示和重连动作 | 前端 | 浏览器验收录屏 | 是 | 待确认 |

### 3.3 Convex 与实时小镇

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| X-01 | 生产 Convex 环境变量已配置，具体值不写入清单 | Convex 负责人 | 脱敏变量名清单 | 是 | 待确认 |
| X-02 | `deploy-convex.sh` 通过 SSH 通道部署函数并完成类型检查 | Convex 负责人 | GitHub job 日志 | 是 | 待确认 |
| X-03 | `init` 与默认世界初始化成功，不重复破坏既有世界 | Convex 负责人 | `defaultWorldStatus` 输出 | 是 | 待确认 |
| X-04 | WebSocket 返回 101，实时玩家/NPC 链路可进入 | Convex/前端 | `DEPLOY_VERIFY_WS_URL` 验收输出及浏览器 Network | 是 | 待确认 |
| X-05 | NPC 仅使用已审核检索证据；无命中时不使用模型常识补全 | 后端/知识运营 | NPC 无命中测试、来源字段 | 是 | 待确认 |

### 3.4 服务器与 Caddy

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| S-01 | 服务器仅暴露 22、80、443；不暴露 3000、5173、8000、3210 | 运维 | 安全组与端口扫描记录 | 是 | 待确认 |
| S-02 | 新版本进入独立只读目录，`current` 原子切换 | 运维 | 服务器发布目录 | 是 | 待确认 |
| S-03 | Caddyfile 通过 validate，reload 后 `/town`、`/clinic` 深链不 404 | 运维 | Caddy 输出与 curl 记录 | 是 | 待确认 |
| S-04 | 回滚目标、数据库备份和恢复步骤已验证 | 运维/后端 | 回滚演练记录 | 是 | 待确认 |

### 3.5 Cloudflare

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| F-01 | 生产域名指向正确源站，SSL/TLS 与 HTTPS 重定向正常 | Cloudflare 管理员 | DNS/SSL 截图、curl | 是 | 待确认 |
| F-02 | `/town/assets/`、`/town/canvas-town/` 长缓存规则不覆盖 `/town/` SPA HTML | Cloudflare 管理员 | Cache Rules 截图 | 是 | 待确认 |
| F-03 | `/api/`、WebSocket 和登录请求不被缓存 | Cloudflare 管理员 | `CF-Cache-Status` 与规则 | 是 | 待确认 |
| F-04 | 发布后清理 `/town/city/*`、`/town/knowledge/*`、`/sitemap.xml` | Cloudflare 管理员 | Purge 记录 | 是 | 待确认 |
| F-05 | Security Events 中 Googlebot/Verified Bot 未被误拦；扫描器拦截规则不误伤合法路径 | Cloudflare 管理员 | 事件筛选截图 | 否 | 待确认 |

### 3.6 微信小程序

| ID | 检查项 | 责任角色 | 证据 | 阻断? | 状态 |
| --- | --- | --- | --- | --- | --- |
| M-01 | `node miniprogram/scripts/test-release.mjs` 返回 `status: ok` | 小程序开发 | 命令输出 | 是 | 待确认 |
| M-02 | 首页直接进入实时小镇；网页地址仅作为失败兜底 | 小程序开发 | 真机录屏 | 是 | 待确认 |
| M-03 | 知识目录搜索、分页、卡片详情和无命中降级可用 | 小程序开发/知识运营 | 真机验收表 | 是 | 待确认 |
| M-04 | 转发、朋友圈分享、分享封面、右上角复制小程序链接可用 | 小程序开发 | 真机录屏 | 是 | 待确认 |
| M-05 | 体验版不出现 CloudBase 测试域名警告页 | 小程序负责人 | 真机截图 | 是 | 待确认 |
| M-06 | 开发者工具编译、真机预览、上传完成；记录版本号与上传时间 | 小程序负责人 | 开发者工具截图 | 是 | 待确认 |
| M-07 | 审核说明不把文化学习功能描述为在线问诊/远程诊疗 | 产品/运营 | 提审文案 | 是 | 待确认 |

## 4. 知识发布门禁

本次交付清单不批准任何知识内容。食药物质、城市素材和 NPC 内容必须另外满足：

1. 原始来源、版本、URL、获取时间、SHA-256 和版权范围完整。
2. 知识页和派生卡经历 `draft → pending_review → approved`。
3. `approved` 必须同时具备人工审核人、审核时间、审核意见和证据字段。
4. 只有审核快照通过后，才允许生成公开卡并同步到数据库/NPC。
5. 无命中、证据冲突、来源过期或涉及诊断/处方/剂量时，必须降级或转医馆。

当前 `knowledge/catalog/food_medicinal_review_decisions.json` 仍没有人工批准记录；因此本清单不能把现有运行时卡视为已审核，也不应执行公开同步。

## 5. 上线时间盒

- T-1：锁定 commit、备份数据库、确认 Environment 变量/Secrets、确认 Cloudflare 规则和回滚版本。
- T0：通过 CI → 部署 Convex → 构建前端 → 暂存上传 → Caddy validate → 原子切换 → 公网验收。
- T+10 分钟：清 Cloudflare 指定旧缓存；复查 `/town/`、静态资源、知识页和 sitemap。
- T+30 分钟：检查 Convex WebSocket、NPC 无命中降级、API 错误率和 Cloudflare Security Events。
- T+1 小时：微信开发者工具编译/真机预览；若体验版可用，再上传审核版本。

## 6. 回滚与已知风险

| 风险 | 处理方式 | 是否阻断 |
| --- | --- | --- |
| CI 任一必需 job 失败 | 停止部署，修复后重新运行；不绕过 `all-pass` | 是 |
| Convex 初始化或 WebSocket 失败 | 保持旧前端版本，恢复 Convex/服务器上一版本 | 是 |
| Caddy validate 失败 | 不切换 `current`，保留旧版本 | 是 |
| Cloudflare 缓存陈旧 | 只按指定 URL Purge，不 Purge Everything | 否，但发布后必须处理 |
| 小程序体验版失败 | 不提审，保留当前线上版本，记录真机日志 | 是 |
| 知识来源或版权未审核 | 隔离内容，保持 `pending_review`，不进入 NPC/公开 API | 是 |

## 7. 交付记录

- 发布 commit：待填写
- Web/Convex 发布版本：待填写
- Cloudflare Purge 时间与执行人：待填写
- 小程序版本/上传时间/体验版二维码：待填写
- 验收报告位置：待填写
- 回滚目标：待填写
