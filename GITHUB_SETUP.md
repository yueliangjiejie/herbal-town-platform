# GitHub 仓库准备

## 建议仓库定位

建议创建一个私有或内部可见的单仓库：`herbal-town-platform`。仓库应同时包含：

- `本草纲目药膳小镇/ai-town`：像素小镇和实时交互前端；
- `倪海厦经方中医辨证系统/frontend`：经方医馆前端；
- `倪海厦经方中医辨证系统/backend`：FastAPI、数据库模型、审核与安全接口；
- `本草纲目药膳小镇/integration`、`deployment`、`docs`：集成契约、生产构建和运营资料。

本地代码已整理到 `clinic/`，远端可以直接作为单一 Git 工作树提交。原来的相邻目录仍保留作备份和旧开发入口，后续以本仓库内 `clinic/` 为准。创建远端前需要确认：

1. GitHub 账号 / 组织名；
2. 仓库名（默认 `herbal-town-platform`）；
3. 可见性（建议 Private）；
4. 是否将 AI Town 原始 MIT 许可证和第三方素材声明一并提交。

本机 `gh` 已安装，但尚未登录 GitHub。登录后再执行初始化、首个提交、推送和 Draft PR，避免把本地环境文件、数据库和上传图片带入仓库。
