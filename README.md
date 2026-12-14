# 回响 · Echoes

让每一次好奇都有回响。

回响是一间个人阅读书房。从一个感兴趣的问题出发，选读一期专题，沿着原文和尤利西斯聊几句，留下自己的想法。隔日再来，可以从书房找回那一段，继续读、写或聊。

**0.116 已可在本地持续试用。** 已验证真实检索、流式对谈、数据库重启与记录回读。真实跨日和 iPhone Safari 真机仍待验证，进度见[产品上下文](PRODUCT_CONTEXT.md#1-当前状态)。

## 从哪里读源码

前端从 [web/index.html](web/index.html) 加载 [main.tsx](web/src/main.tsx)。React 组件使用 TypeScript，文件扩展名为 `.tsx`。沿着一次阅读可以找到这些实现。

| 想了解什么 | 从这里开始 |
| --- | --- |
| 漫游、提问和阅读 | [漫游](web/src/roam.tsx) · [阅读器](web/src/reader.tsx) |
| 从原段对谈、保存想法 | [对谈](web/src/talk.tsx) · [服务端对谈](server/echoes/dialogue.py) · [思想轨迹](web/src/thoughtTrail.tsx) |
| 在书房找回旧刊 | [书房](web/src/study.tsx) · [书架与续读](web/src/issueShelf.tsx) |
| 请求怎样到达数据库 | [前端数据接口](web/src/data.ts) → [Python / FastAPI](server/echoes/api.py) → [PostgreSQL](server/echoes/db.py) |

设计探索放在 [prototype/](prototype/)，历代 PRD、单文件原型与回归用例保留在 [releases/](releases/)。两处的 HTML 由 [.gitattributes](.gitattributes) 排除在 GitHub 语言统计之外，仍可打开和测试。

## 本地运行

准备 Git、Node.js、pnpm、uv 和 Docker Desktop（含 Compose）。从仓库根目录执行。

1. **先检查。** `bash scripts/dev-local.sh check` 按锁文件安装依赖，构建前端并运行回归。无需模型密钥。没有测试数据库时，依赖 PostgreSQL 的测试会显示跳过。
2. **准备私人书房。** 登录需要[认证模块](server/echoes/auth.py)可读的 bcrypt 格式 htpasswd 文件，默认路径为 `~/.config/echoes/mobile/reader.htpasswd`，也可用 `ECHOES_READER_AUTH` 指定。模型配置由[服务端](server/echoes/provider.py)读取，使用环境变量或 `~/.config/echoes/server.env`。凭据和私人资料保留在仓库外。
3. **启动。** 运行 `bash scripts/dev-local.sh`，或在 Mac 双击[启动回响.command](启动回响.command)。服务就绪后打开 [127.0.0.1:8765](http://127.0.0.1:8765)。在服务终端按 Ctrl+C 停止应用。

## 版本与交付

`main` 是默认源码分支。开发中的改动先在独立分支验证。受保护的云端试用由 `codex/echoes-preview` 的独立部署包更新，功能范围见[邀请版说明](deploy/phase4/README.md)。更新源码不会自动发布生产服务。

### 检查与发布

- 推送源码分支或向 `main` 提 PR 后，查看 [Echoes CI](https://github.com/dyingcowboy/Echoes/actions/workflows/ci.yml) 的本地版和邀请版两项检查。先在功能分支跑绿，再将同一提交合入主线。
- 更新邀请版时，等 `main` 的 CI 通过，在 [Publish invited Preview](https://github.com/dyingcowboy/Echoes/actions/workflows/preview.yml) 选 `main`，点 **Run workflow**。也可执行 `gh workflow run preview.yml --ref main`。选中 `dry_run` 可先查看差异。
- 工作流使用这个提交已经测过的包。[发布、数据库变更和回退](deploy/phase4/README.md#github-actions-发布) · [打开固定入口](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/)。

[开发和验收](docs/WORKFLOW.md#并行开发与集成) · [工程案例](docs/AI_NATIVE_ENGINEERING.md) · [部署与回退](deploy/README.md#git-分支预览)
