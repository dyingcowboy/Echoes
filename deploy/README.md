# Echoes 部署与迁移

## Git 分支预览

**正式发布**　开发分支先验收，获准推送 `main` 即触发 Vercel Production。[正式入口](https://echoesroom.vercel.app/)公开登录页，书房需要登录，注册需要邀请码。

**同步验收**　[自动检查](https://github.com/dyingcowboy/Echoes/actions/workflows/ci.yml) → [发布邀请版](https://github.com/dyingcowboy/Echoes/actions/workflows/preview.yml) → [固定入口](https://echoesroom.vercel.app/)。使用 [GitHub Actions 发布流程](phase4/README.md#github-actions-发布)。下方历史单人版脚本仅供复查。

[书房直达](https://echoesroom.vercel.app/#/study) · [初访问卷](https://echoesroom.vercel.app/#/welcome) · [原分支网址](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/)。前两个链接进入 Production，原分支网址进入受保护的 Preview，切换域名需重新登录。域名变更时同步核对[后端白名单](phase4/app.py)、[验包测试](../server/tests/preview_package.py)和[发布检查](../.github/workflows/preview.yml)。

| 交付目标 | 生效的配置 | 验收依据 |
| --- | --- | --- |
| GitHub 默认源码 `main` | [根目录 vercel.json](../vercel.json) 从 `main` 自动构建 Production，`codex/*` 源码分支构建 Preview。推送后 CI 通过会[自动更新邀请预览](phase4/README.md#github-actions-发布) | 核对源码提交和 Actions 发布结果，正式域名的 `/health` 必须返回 production 和主线提交 |
| 邀请版 `codex/echoes-preview` | [打包脚本](phase4/build.sh) 单独复制[预览配置](phase2/vercel.json)，只允许该分支自动部署 | 核对部署包提交、Vercel 目标为 Preview 和预览域名实测结果 |

Vercel 项目仍将 `main` 识别为生产分支。每次同步前，检查**待推送提交自身**的 [Git 部署规则](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)和项目设置。旧分支可能沿用不同配置。源码推送的授权不包含手动部署、提升到 Production 或变更访问保护。操作步骤见[开发工作流](../docs/WORKFLOW.md#并行开发与集成)。

[版本和差异](../docs/PRODUCT_PARITY.md) · [主线发布与回退](phase4/README.md#github-actions-发布)。邀请包复用正式业务和同一 Web 构建，早期 phase2、phase3 构建仅从固定 Git 历史复现。两阶段数据库迁移与计费适配仍是现有部署的依赖。

### 原单人 Git 预览

2026-12-14 · [固定试用入口](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/) · [本次不可变地址](https://echoes-3xo8ss4go-echoes23.vercel.app/) · [提交 5d7ea0e](https://github.com/dyingcowboy/Echoes/commit/5d7ea0e459567c0be2328f1f8199960f073137c7) · [部署详情](https://vercel.com/echoes23/echoes/GChNMGGErp2wFHwkFGCz5YX9LxwF)

固定入口随 `codex/echoes-preview` 的成功部署更新。第三阶段全栈测试版使用同一套 Vercel 访问保护、书房测试账号、Neon `phase3-ai` 分支和限额。只使用合成资料。先登录有访问权的 Vercel 账号，再登录测试书房。切换域名需要重新登录。

### 发布边界

- GitHub 仓库 `dyingcowboy/Echoes` 已连接 `echoes23/echoes`。原单人部署包来源为 `ebe4ddc` 的干净构建及两处部署修正。只接受 Vercel 提供的本次部署域名与[分支域名](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_branch_url)。保留三份旧 Preview，未同步开发工作区中的未提交功能。
- 现有四项机密都限定 Preview，仍可能被同项目其他可信度不足的 Preview 构建读取。[分支变量](https://vercel.com/docs/environment-variables#preview-environment-variables)支持按分支配置。开放协作前应将机密收窄到可信分支并验证其他分支无法读取。当前未调整原有变量和项目保护设置。

### 复测与更新

先在干净、已检验的源码版本上构建。切勿直接上传整个工作区。下列命令在仓库外准备新包并验证服务入口，均不发布。

```bash
stage=$(mktemp -d)
bash deploy/phase3/build.sh "$stage"
.venv/bin/python -I -B server/tests/preview_package.py "$stage"
(cd "$stage" && vercel deploy --dry --environment preview --scope echoes23 --project echoes)
git ls-remote --heads origin refs/heads/codex/echoes-preview refs/heads/main
```

核对上传清单和上一版部署包差异，确保没有环境文件、凭据、私人材料和开发产物。独立索引从最新的部署分支提交开始，只加入审核过的文件，清除过期带哈希资源，检查变更后提交。仅在本地部署分支已指向该新提交、确认目标仍为 Preview 后推送。禁止强推。

```bash
git diff --stat origin/codex/echoes-preview..codex/echoes-preview
git push origin refs/heads/codex/echoes-preview:refs/heads/codex/echoes-preview
vercel inspect https://echoes-git-codex-echoes-preview-echoes23.vercel.app --scope echoes23
```

检查 GitHub 的 Vercel 状态、部署来源与提交号，核实目标为 Preview。固定地址异常时先用上一版独立地址，必要时在部署分支上新建回退提交。旧包仍共享测试数据库，代码回退不回滚数据。

本次验收通过 60 项后端测试和 10 组前端回归。原包拒绝固定域名，修正后隔离测试覆盖新旧域名、陌生域名拒绝、身份校验、禁止长任务与非 Preview 保护。Vercel 文件树 API 对本次 Git 部署返回 404，改用 GitHub 远端树逐一核对全部 36 个文件，确认 Vercel 指向同一提交。18 个线上静态文件与构建包哈希一致，两张图片在连接中断后重试成功。

固定入口匿名访问返回 302，Vercel 登录后首页和健康检查返回 200，书房未登录时私有接口返回 401。Chrome 390 像素视口写入合成手记，在全新会话回读并移除该条测试记录。真实 DeepSeek 回复分 19 次显示，刷新后回读一致。新增一次调用、546 tokens、费用上界 ¥0.001452，验收结束时累计 2,132 tokens 和 ¥0.016310。测试浏览器仅访问分支域名，未进行真机关机测试。

## Vercel 试读预览

2026-12-13 · [打开 Preview](https://echoes-g459s05jr-echoes23.vercel.app/) · [部署详情](https://vercel.com/echoes23/echoes/GHP8NJ5UEwRT3SwkHJ5Rvx2HCdPT)。需要登录有项目访问权的 Vercel 账号。匿名请求返回 302。Chrome 已在该地址打开《开往诗里的公交车》并切换译文。390 像素移动视口验证使用同一份本地静态构建，未测 iPhone 真机。

项目 `echoes23/echoes` 使用 Hobby。首次指定 Preview 被 CLI 以 `first_deployment_production` 拒绝，项目当时有 0 条部署。[Vercel 首次部署规则](https://vercel.com/docs/deployments/environments)要求先有 Production 记录。经用户一次性授权，在仓库外仅用 91 字节的空白 `index.html` 做了[暂存部署](https://vercel.com/docs/cli/deploy#skip-domain)。该部署为 Ready，分配别名为 0，未执行 promote。项目的构建、安装、输出目录和登录保护设置前后相同，未绑定或修改 echoesroom.cn。项目只列出 Vercel 默认域名。

| 层次 | 本轮状态与兼容性 |
| --- | --- |
| 前端 | [Vite](https://vercel.com/docs/frameworks/frontend/vite) 在本地构建 React 与 TypeScript。使用现有井号路由，页面刷新回到同一个入口。试读模式在发起请求前隔离 API，仅使用编辑选荐、三段原创样文和预置译文。字号、模式、段落位置依赖浏览器本地存储。音视频按钮只跳原站。 |
| 后端 | [FastAPI 可部署为一个函数](https://vercel.com/docs/frameworks/backend/fastapi)。现有服务启动时连接数据库、迁移并初始化模型配置，登录依赖本机密码摘要文件和同源 Cookie，默认可信主机不含 Preview。问卷还读取 0.24 样刊，部分字幕处理需要 yt-dlp。本轮未部署后端。 |
| 数据库 | PostgreSQL 17 在 Mac 的 Docker 卷，监听 127.0.0.1:55432。云函数无法通过该地址访问 Mac。[Vercel 支持外部 Postgres](https://vercel.com/docs/postgres)，本轮未开通数据库或复制用户数据。 |
| 持久化 | [函数文件系统](https://vercel.com/docs/functions/runtimes)只读，临时目录随实例结束而丢失。文章、段落、手记、字幕和费用账本仍由本机 PostgreSQL 保存。预览的书房与对谈只能看界面，写入会被拦截。 |
| 后台任务 | 每日编选、专题使用 FastAPI BackgroundTasks，专题另用线程池。启动逻辑默认暂停所有运行中任务，多实例冷启动可能打断其他实例。[Hobby 函数最长 300 秒](https://vercel.com/docs/plans/hobby)，[每条 Cron 最多每天一次](https://vercel.com/docs/cron-jobs/usage-and-pricing)，无法据此保证多轮搜索、抓取和重试完成。未启动云端 Agent 或调用付费模型。 |

### 更新已有 Preview

从仓库根目录执行。先确认团队为 Hobby、已关联项目为 `echoes23/echoes` 且已有首次部署记录。不要重复初始化。使用专用目录以免覆盖本机服务的 `web/dist`。运行检查后先核对上传清单。

```bash
vercel project inspect --non-interactive
bash scripts/dev-local.sh check
pnpm --dir web run build --mode vercel-preview --outDir dist-preview
NODE_PATH="$PWD/web/node_modules" node server/tests/vercel-preview.cjs web/dist-preview
vercel deploy --dry --environment preview --scope echoes23
```

本次只上传 `vercel.json` 和 `web/dist-preview/` 中的 18 个静态文件。远端清单与本地文件哈希逐一相符。若包含环境文件、源代码、私有材料或额外资源，先检查 `.vercelignore` 和 `web/public`。确认清单后运行下列命令。校验返回值中 `environment` 为 `preview`，`readyState` 为 `READY`。

```bash
vercel deploy --environment preview --scope echoes23 --yes --json
```

**接入真实服务的最小方案**　优先保留 Mac 上的 FastAPI、PostgreSQL 和后台任务。在单独测试环境准备稳定 HTTPS 后端入口，保留入口和应用鉴权，核对 Host、Origin、Cookie 及问卷资源路径，再为完整前端配置同源转发。先用隔离测试数据验证未登录拒绝、登录后读写和重开手记。不要将临时隧道地址或凭据打进浏览器包。若要脱离 Mac，再评估独立数据库和可恢复的任务执行进程。本轮未开通这些服务。

## Vercel 全栈测试

2026-12-13 · [第二阶段 Preview](https://echoes-hz8vlevbh-echoes23.vercel.app/) · [部署详情](https://vercel.com/echoes23/echoes/Ajx2XkMfCDJyHn5T4fZJE7GUjJs3)。与第一阶段共用 Hobby 项目，使用独立构建、部署地址和数据库。保留上方的静态地址。没有 Production 发布、DNS 或项目构建设置变更。

### 体验与验证

1. 用有访问权的 Vercel 账号进入 Preview。通过外层保护后，再用本机私有目录 `~/.config/echoes/phase2/reader.json` 中的专用测试账号登录书房。只填测试材料。
2. 打开「我的手记」→「写点什么」→「保存想法」。打开样文可以摘录和写段落手记。「影音收藏」→「收藏测试链接」→「存入书房」保存合成音频链接和标题。未接入音频内容、字幕或播放服务。
3. 从「账号与退出」退出，换一个浏览器会话登录，再打开手记、摘录和影音收藏。Chrome 390 像素视口已通过。自动 HTTP 测试还验证了未登录、错误密码和注销后的旧会话返回 401，跨来源写入和启动专题返回 403。

测试时已停止临时 FastAPI 与 PG17 容器。浏览器仅允许请求该部署域名，云端函数在 iad1 读写 Neon。Neon 复查有 1 篇样文、3 条手记、1 处摘录和 2 条影音记录。没有模型请求、后台任务或剩余测试会话。未关闭整台 Mac，未做手机断网切换或 iPhone 真机验收。

### 部署边界

- [Vercel FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) 使用根目录 `app.py`，Vite 静态文件放在 `public/`。第二阶段入口只允许本轮所需接口。启动时跳过建表、恢复任务和模型初始化。文章导入、问卷、AI、长任务仍依赖完整本地环境。
- [Neon Free](https://neon.com/pricing) 的 `echoes-phase2` 项目位于 AWS 美东一区，测试使用独立 `preview` 分支，主分支保持初始状态。PG 17.12 可运行现有 `schema.sql` 与 `study.sql`，共 27 张表。只验证了从空库建表和合成数据，未测试私人旧库升级。免费实例空闲后可能需要唤醒。
- `deploy/phase2/migrate.py` 必须在本机运行。先核对分支 ID 与空库或样文标记，使用一次性直连环境变量，在一个事务中迁移、写入样文和授予权限。重复迁移在隔离 PG17 上已验证保留测试数据。运行时用 [Neon 事务池](https://neon.com/docs/connect/connection-pooling) 与 TLS 主机校验，关闭 psycopg 自动预编译。SQL 角色 `echoes_preview` 无建表、建库、建角色或管理成员权限。新建云端角色默认禁止登录，按 [Neon 角色文档](https://neon.com/docs/manage/roles) 完成密码初始化和 CLI 重置后再允许登录。
- 仅在 Vercel Preview 配置两项[敏感环境变量](https://vercel.com/docs/environment-variables/sensitive-environment-variables)。`ECHOES_TEST_DATABASE_URL` 是受限角色的池化连接，`ECHOES_TEST_READER` 是测试用户名与 bcrypt 摘要。它们属于该项目的 Preview 环境，后续 Preview 也会继承。未配置 Production 或 Development 变量。不要把连接串、浏览器会话或明文密码粘贴到命令行、日志或仓库。
- 沿用单读者模型。数据库只存登录令牌摘要，Cookie 在 HTTPS 上启用 Secure、HttpOnly 和 SameSite=Lax。现有手记和收藏没有按用户分区，登录限流也只在单个函数实例内生效。测试库与私人书房隔离，同一测试账号的所有会话共享内容。开放多人访问前需增加按用户归属的授权与隔离测试。

### 复测与构建

项目级 [Neon 技能](https://neon.com/.well-known/agent-skills/neon/SKILL.md) 以 `.agents/skills/` 和 `skills-lock.json` 管理。`.codex/config.toml` 中的 [Neon MCP](https://neon.com/docs/ai/neon-mcp-server) 使用 OAuth、只读模式和项目范围限制。CLI 的本地指针 `.neon` 已忽略。切换测试分支用 `--no-env-pull` 保留现有本机环境。

在仓库根目录运行下列检查。HTTP 测试会在测试分支更新合成记录，使用 Vercel [短期开发身份](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources) 访问已受保护的 Preview。

```bash
neon --no-analytics skills status
neon --no-analytics status --current-branch
neon --no-analytics diff main --branch preview
vercel env run --scope echoes23 --project echoes --environment development -- \
  .venv/bin/python server/tests/phase2_smoke.py https://echoes-hz8vlevbh-echoes23.vercel.app
```

重新构建时在仓库外准备空目录。本轮上传清单为 34 个文件，远端源文件哈希全部相符。应排除环境文件、私有数据、测试、迁移工具与 SQL。

```bash
stage=$(mktemp -d)
bash deploy/phase2/build.sh "$stage"
(cd "$stage" && vercel deploy --dry --project echoes --scope echoes23 --environment preview)
# 人工核对上传清单后，单独执行
(cd "$stage" && vercel deploy --project echoes --scope echoes23 --environment preview --yes --json)
```

## 第三阶段 AI 测试

2026-12-13 · [对谈入口](https://echoes-mi05bkq9h-echoes23.vercel.app/#/talk) · [资料检索和测试用量](https://echoes-mi05bkq9h-echoes23.vercel.app/) · [部署详情](https://vercel.com/echoes23/echoes/DLmeg5m5etc1TgYXQs8gMpQH8mcu)

登录有项目权限的 Vercel 账号，再用第二阶段的测试书房账号登录。第三阶段连接独立的 Neon Free `phase3-ai` 分支，来自已确认空库的 `main`。没有复制第二阶段记录或私人库。只填合成资料，输入、相关手记摘句、历史片段、翻译原文和检索词可能发送给 DeepSeek。仅一个测试账号，未开放注册。

### 已验证范围

- Vercel Hobby 在 iad1 运行一个 FastAPI 函数。对谈调用 [DeepSeek 流式接口](https://api-docs.deepseek.com/api/create-completion)，逐段转发正文。收到正常结束标记后，回复、原段引用和手记摘句才在 Neon 一起提交。中途异常不保存残缺对话。侧栏可以重开历史。
- 模型上下文包含最近 3 轮前文，在最近 40 条记录中按关键词提取至多 2 条相关对谈，复用原有书房匹配，最多引用 2 个原段和 1 条手记。为控制输入长度还会裁剪。没有验证任意久远或语义改写后的记忆召回，未接入云端尤里卡判定。
- 第一轮 HTTP 实测收到 88 个文本片段，首段约 1.88 秒，保存约 2.76 秒。退出登录后新建对谈，不传前轮 ID，准确找回随机暗号。带前轮 ID 续聊也能重开历史。
- Chrome 390 像素视口首次发现输入框失焦时，发送按钮在点击期间移位。仅在第三阶段保持输入框焦点，鼠标和模拟触屏回归均通过。修复后的线上页面在新会话中从合成手记找回随机编号，有 1 条引用，回复文字更新 53 次。再次重登后侧栏回读一致。
- [Search 和 Fetch](https://api-docs.deepseek.com/zh-cn/guides/search/) 分别查到 4 条公开来源和 3,174 字符的 RFC 1149 测试文档。网页提供检索入口，Fetch 仅允许固定公开样本。样文第 3 段实际调用模型翻译，第二次读取零新增调用。前两段是预置译文。未验证整篇长文翻译、任意页面访问或多轮专题编排。
- 保留 Vercel 访问保护、同源检查与单读者 Cookie。匿名访问跳转 Vercel 登录，未登录书房不能调用 AI。临时 FastAPI 与 PostgreSQL 容器已关停，Chrome 仅允许访问目标部署域名。未关闭整台 Mac，未测真机。三个版本的在线 HTML 和脚本均与各自本地构建匹配。

### 费用与资源

两项新增 [Preview 敏感变量](https://vercel.com/docs/environment-variables/sensitive-environment-variables) 为 `DEEPSEEK_API_KEY` 和 `ECHOES_AI_DATABASE_URL`。复用授权账号与现有测试登录摘要。数据库使用第三阶段分支自己的受限角色。没有把密钥写入 Git、网页或上传目录。变量对本项目之后创建的 Preview 生效，后续只部署可信代码。未设置 Production 或 Development 密钥。

第三阶段两次部署共用同一云端测试账本，和本机账本独立。按单读者总量限制每分钟 6 次、滚动 24 小时 40 次。单次输入按 UTF-8 字节数加裕量估计，上限 8,192，输出上限 512 tokens。累计 50,000 tokens 或 ¥0.25 预算不足时拒绝新请求。每次调用先锁定预算行并预留上界，释放事务后请求模型。用量不明时保留预留额，不自动重试。临时库 10 路并发验证通过 6 次、拒绝 4 次。

| 本轮观测 | 结果 |
| --- | --- |
| DeepSeek Flash | 4 次对谈、1 次翻译，共输入 1,305 tokens、输出 281 tokens |
| 独立检索与正文提取 | 各 1 次，合计 ¥0.010000 |
| 费用上界 | 按 [Flash 峰值无缓存价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) 估算，模型 ¥0.004858，全部 ¥0.014858，无用量不明记录。以供应商账单为准 |
| Vercel | 两次第三阶段部署合计观测 75 次函数调用，含登录、回归与预期拒绝。执行 21.069 秒，CPU 9.368 秒，峰值内存 214 MB，无平台错误 |
| Neon | 测试数据库的 PostgreSQL 逻辑大小约 8.45 MiB，包含系统表。未取得独立分支精确 CU 小时或账单用量 |

这些限制只约束第三阶段程序，无法限制同一个 DeepSeek 账号在其他应用的开销。未充值、未开通付费服务、未改 DNS、未发布 Production。

### 检查点与复测

本地分支 `codex/phase2-verified`（`850e760`，34 个文件）和 `codex/phase3-verified`（`59507ab`，36 个文件）保存各自经远端哈希核验的部署包。独立于日常开发分支，未存入混合开发改动、原始 React 工程、数据库或密钥。需要回退时可直接使用上方第二阶段 URL。检查旧包无需切换工作分支。

```bash
stage=$(mktemp -d)
git archive codex/phase2-verified | tar -x -C "$stage"
(cd "$stage" && vercel deploy --dry --project echoes --scope echoes23 --environment preview)
```

要从当前工作区构建第三阶段，可在新的空目录运行下列命令。浏览器回归要求 Node 能解析 Playwright，并安装 Chrome。预览迁移脚本只接受专用分支或指定临时库，使用本机临时直连环境变量，切勿在云函数启动时执行。原有 Neon CLI 本地指针仍指向第二阶段，操作第三阶段时明确指定 `--branch phase3-ai`。

```bash
stage=$(mktemp -d)
bash deploy/phase3/build.sh "$stage"
node server/tests/phase3-browser.cjs "$stage/public"
(cd "$stage" && vercel deploy --dry --project echoes --scope echoes23 --environment preview)
```

以下命令会真实计费并写入合成测试对谈。使用 Vercel 开发身份通过访问保护，模型密钥仅由 Preview 服务端使用。

```bash
vercel env run --scope echoes23 --project echoes --environment development -- \
  .venv/bin/python server/tests/phase3_smoke.py --live https://echoes-mi05bkq9h-echoes23.vercel.app
```

### 长任务建议

现有每日编选和专题使用进程内任务与线程池。多轮检索、抓取、筛选可能超过 [Hobby 单次函数 300 秒的上限](https://vercel.com/docs/functions/limitations)，进程结束也会丢失内存状态。[Hobby Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) 每个任务至多每天运行一次，不适合分钟级续跑。本阶段继续禁用这些入口。下一步建议先复用 Neon 的 jobs 和 requests 表，每次认领一个有时限的步骤，持久化结果、费用和恢复位置，通过幂等键避免重复计费。优先验证断点恢复、超时和取消，再决定是否引入独立执行服务。

## 上海单机方案

上海 ECS 上运行 `app` 和 PostgreSQL 17（`db`），由 `caddy` 对私人书房统一鉴权并管理 HTTPS。主机与域名的首年合计授权上限为 ¥140，AI 单独沿用原库的累计 ¥20 上限。实际域名、备案与购买状态见 [产品上下文](../PRODUCT_CONTEXT.md)。

## 测试阶段的手机入口

手机和 Mac 连接同一 Wi-Fi 时可以收藏 [打开回响](http://xixuanshideMacBook-Air.local:18766/)。此地址只跳转至当前受登录保护的 HTTPS 书房。外网访问使用 Mac 私人登录卡里的最新地址。现有 Mac 的入口服务使用 `python3 scripts/mobile-entry.py --interface en0` 启动，读取本机隧道分配记录、更新 Apache 的来源许可与登录卡。Mac 需要保持唤醒并联网。

## 准备主机

域名由主人选定并实名，首次备案或新增接入由本人完成。在 ICP 备案通过后再将域名 A 记录指向上海实例并开放 TCP 80、443，SSH 管理入口限制为管理员来源。按要求展示备案号并办理网站开通后的公安联网备案。[个人网站备案指南](https://help.aliyun.com/zh/icp-filing/basic-icp-service/getting-started/quick-start-for-icp-filing-for-personal-websites)

以下 Mac 命令在仓库根目录执行。`cloud` 填已核对服务器指纹、有权管理 Docker 和 `/etc/echoes` 的 SSH 别名。云端命令按 Linux 管理员 shell 编写，主机需有 Docker Engine、Compose v2 和公网出站网络。

```bash
read -r -p '上海服务器 SSH 别名：' cloud  # 使用 Bash
set -e -o pipefail
docker buildx build --platform linux/amd64 --load -t echoes-app:0.24-amd64 .
docker save echoes-app:0.24-amd64 | gzip | ssh "$cloud" 'gzip -dc | docker load'
ssh "$cloud" 'install -d -m 700 /opt/echoes/deploy /etc/echoes /var/backups/echoes'
scp deploy/compose.yaml deploy/Caddyfile "$cloud:/opt/echoes/deploy/"
scp "$HOME/.config/echoes/server.env" "$cloud:/etc/echoes/provider.env"
tr ':' ' ' < "$HOME/.config/echoes/mobile/reader.htpasswd" |
  ssh "$cloud" 'umask 077; cat > /etc/echoes/reader-auth'
```

最后一条仅传现有手机登录入口的 bcrypt 摘要。云端在 `/etc/echoes/cloud.env` 填写 `ECHOES_DOMAIN=已确认的完整域名`（纯主机名）。模型名、密钥沿用 `provider.env`；在云端首次初始化时单独生成数据库密码。下列 `dc` 函数在后续云端命令中通用。

```bash
umask 077
test -s /etc/echoes/db-password || openssl rand -hex 32 > /etc/echoes/db-password
chmod 700 /etc/echoes
chmod 444 /etc/echoes/{db-password,provider.env,reader-auth}
cd /opt/echoes
dc() { docker compose --env-file /etc/echoes/cloud.env -f deploy/compose.yaml "$@"; }
dc up -d --wait db
```

宿主机秘密目录仅管理员可进入，容器通过只读文件挂载取得各自所需的凭据。准备阶段只启动数据库，暂时关着 Caddy 和云端应用。

## 切换到云端

1. 先关闭旧公网入口，在 Mac 书房暂停正在编选的专题。等运行任务和待结算请求均为 0，正常终止该项目的 Uvicorn，保留本机 PostgreSQL。这样最后一次备份之后只有云端可以接受手记和模型请求。

```bash
docker compose exec -T db psql -X -At -U echoes -d echoes -c \
  "SELECT (SELECT count(*) FROM jobs WHERE state='running'), (SELECT count(*) FROM requests WHERE status='reserved');"
# 两项均为 0 后再操作。核对监听进程确为本项目，再向它发送 TERM。
echoes_pid=$(lsof -nP -tiTCP:8765 -sTCP:LISTEN)
case "$(ps -p "$echoes_pid" -o command=)" in
  *"uvicorn echoes.api:app --app-dir server"*) kill -TERM "$echoes_pid" ;;
  *) echo '监听进程与 Echoes 启动命令不匹配，请检查。'; exit 1 ;;
esac
while kill -0 "$echoes_pid" 2>/dev/null; do sleep 1; done
```

2. 在 Mac 私有目录保存最终转储和校验清单。清单逐表比较行数和包含所有字段的内容摘要，覆盖原文、来源链接、段落锚点、手记、陈列以及 `budget` 和 `requests`。

```bash
umask 077
backup=$(mktemp -d "$HOME/echoes-migration.XXXXXX")
docker compose exec -T db pg_dump -U echoes -d echoes -Fc --no-acl > "$backup/echoes.dump"
cat > "$backup/check.sql" <<'SQL'
SELECT format(
  'SELECT %L,count(*),md5(coalesce(string_agg(h, %L ORDER BY h COLLATE "C"),%L)) FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,%L)),%L) h FROM public.%I t) x',
  tablename,'','','UTF8','hex',tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
docker compose exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U echoes -d echoes \
  < "$backup/check.sql" > "$backup/source.manifest"
scp -r "$backup" "$cloud:/var/backups/echoes/"
basename "$backup"  # 对应云端备份子目录
```

3. 在云端填入上一步打印的目录名。从空库一次性恢复。已有运行数据时另建恢复目标，避免覆盖后来新增的手记或费用。

```bash
set -eu
read -r -p '迁移备份子目录名：' archive
restore=/var/backups/echoes/$archive
test "$(dc exec -T db psql -XqAt -U echoes -d echoes -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname='public'")" = 0
dc exec -T db pg_restore --single-transaction --exit-on-error --no-owner --no-acl \
  -U echoes -d echoes < "$restore/echoes.dump"
dc exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U echoes -d echoes \
  < "$restore/check.sql" > "$restore/restored.manifest"
cmp "$restore/source.manifest" "$restore/restored.manifest"
dc up -d --wait app
# 域名解析、备案及安全组均就绪后
dc up -d caddy
dc ps
```

4. 在手机 Safari 用域名打开 `/#/study`。匿名打开 `/api/library` 应要求登录；登录后用两个词找回旧原段和关联手记。确认 `/api/budget` 与迁移前的累计值相同，再保存并重开一条真实手记。到此之后以云端数据库为准，本机旧站保持停止。

## 备份与回退

在云端用相同的 `dc` 函数创建新备份，定期把转储经 SSH 取回 Mac 的私有目录，并在独立空库用上述恢复命令抽查。保留 `/etc/echoes` 的私有备份以及 Compose 的数据库卷和 Caddy 证书卷。

```bash
umask 077
save=/var/backups/echoes/echoes-$(date -u +%Y%m%dT%H%M%SZ).dump
dc exec -T db pg_dump -U echoes -d echoes -Fc --no-acl > "$save.partial" &&
  mv "$save.partial" "$save"
```

云端尚未写入任何新数据时，可先停 `dc stop caddy app`，再在 Mac 用 `bash scripts/dev-local.sh` 恢复原书房。一旦云端接受了写入或付费请求，先停止入口并等待费用结算，停止 `app` 后转储最新云库，恢复到新建的本地 PostgreSQL 17 数据卷并比对清单，再切回该库。回退使用最新账本，避免恢复旧快照后重复支出。

**本机演练（2026-12-12）**：从同一个只读快照导出实际试用库，在断网的临时 PostgreSQL 17 容器恢复，24 张表的行数与内容摘要全部一致。核对了 18 篇来源、25 个版本、151 段原文、12 条专题出处、3 条手记和 216 条费用请求，累计上界 ¥1.053896。源库陈列为 0，另在隔离库用 1 件测试陈列验证了位置与原段共同恢复。演练未调用模型，临时容器及转储已删除。正式上海机器与 iPhone Safari 的结果应以实际上线验收补记。
