# 邀请制书房、立体刊物与初访

2026-12-14 · 0.116.0 · [固定入口](https://echoesroom.vercel.app/) · [书房](https://echoesroom.vercel.app/#/study) · [原分支网址](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/)。两个域名跟随同一预览分支更新，切换域名需重新登录。

## 0.116 邀请版变更

在「漫游」写下主题，直接点「成刊」或先聊一句。每次使用原有的一次检索，最多选取 5 份公开材料。能提取文本时标明「检索节选」，否则保留原刊链接。未开放本机版的多轮后台编选、全文导入和影音处理。成刊后直接选读，点「保存到书架」原地确认。进「书房」点场景中的「书架」，切换封面、续读、合上归位。取下后仍能从「往期专题」找回。「重逢」也能打开同一座书架。手记、摘录、影音和往期专题各占一层。点栏名或右上角「设置 → 阅读档案」，可按分类挑选。房间内的暂停键可同时停止动效和猫咪短句。

提问框下方优先展示最近一期可读、未上架的专题。没有合适往期时，可打开 AI 编选的《夜航三帖》。三首诗按维基文库所载版本转为简体，依次是[李白《峨眉山月歌》](https://zh.wikisource.org/wiki/峨眉山月歌)、[张继《枫桥夜泊》](https://zh.wikisource.org/wiki/楓橋夜泊)、[王安石《泊船瓜洲》](https://zh.wikisource.org/wiki/泊船瓜洲)。该期随应用提供，打开时只在当前书房建刊，不调用外部服务。右上角「逛逛」仅展示预告。

「阅读档案 → 思想」可翻开布面手记、续写、回查出处和接着聊。主动从手记发起对谈时附上相关思想轨迹。对谈暂只保留文字输入。文艺卡可分享或保存正面图片，不含初访回答和背面私信。

## 新版初访源码（待迁移和发布）

本地与邀请版新用户先做两次手绘卡选择，保存即得到文艺 MBTI 初始画像。可直接进入书房或继续领取文艺卡。旧用户的完成状态、历史兴趣和已领卡片保留。取消手填标签，只保留豆瓣 ID 选填。点击读取才查询公开标记，ID 不入库、不传模型。`profile.initial_preferences` 分开保存两次点选的内容、选中的一部作品及其状态，以及 `portrait` 中回响的暂定判断和探索方向。提前选中的豆瓣标记会影响出题顺序。若自愿加映一题，`encore` 记录系统提供的场景和读者选中的细节，旧画像和仅答两题时不需要此字段。邀请版普通搜索仍按输入检索。`bash deploy/phase4/test.sh` 用合成资料替代真实豆瓣读取和模型响应。

发布前须按下文流程为现有书房迁移新增字段并核实[封面素材的公开分发许可](../../prototype/literary-intro/SOURCES.md)。本地验包不会更新线上数据库或发布摘要。

## 使用方式（当前线上 0.116）

1. 先通过 Vercel 访问保护。书房主人在「右上角设置 → 邀请新读者」生成一次性邀请码。请单独保管，只交给已有访问权限的受邀人。邀请码仅在生成时显示，24 小时后失效。
2. 受邀人在相同网址的登录页点「有邀请码？注册书房」。已登录的人可从「右上角设置 → 账号与退出」退出，或使用独立浏览器会话。注册成功自动登录，打开「初次见面」。
3. 可以输入作品名或手选作品，选择「挑几个答案」或「多聊两句」。点「先去漫游」跳过，以后在[书房 → 文艺人格](https://echoesroom.vercel.app/#/portrait)补做或翻看文艺卡。旧书房保留已完成标记。
4. 仅填写合成测试资料。生成卡片、追问和其他 AI 功能会将必要内容发送给 DeepSeek。所有读者共用原来的 ¥0.25 和 50,000 tokens 累计上限。未开放豆瓣导入、每日自动编选、尤里卡或自助找回密码。

## 数据边界

- 主人仍用仅限 Preview 的 `ECHOES_TEST_READER` 账号名和 bcrypt 摘要。旧的固定版本地址可能接受之前的凭据。既有不可变部署没有删除，旧版会话不受新版认可。
- 在 `phase3-ai` 分支上新增 `echoes_access`，保存邀请摘要、账号名、bcrypt 密码摘要、会话摘要和登录限流。邀请领取、账号绑定、会话创建使用同一事务。主人使用原有 `public` 书房，另预留 6 间独立书房。已注册的账号长期占用名额。未使用的邀请码过期后可重新发放。
- 每次请求从服务端会话确认书房，每个业务事务只查该书房的 PostgreSQL schema。未设置身份时拒绝业务查询。所有人共用受限数据库角色，隔离依赖应用绑定事务，数据库没有按用户分配独立角色。登录、限流与 AI 记账走共享表。仅用于受保护的小规模测试。
- 每间书房在原有刊物和阅读表上增加 `saved_editions`、`edition_progress` 和 `thought_entries`。新版入口启用这些表，旧版仍可读取旧表。数据库结构更新先于新版部署，不会把本机刊物带到云端。
- 手记、收藏、对谈和问卷属于各自的书房。浏览器字号、阅读模式和段落位置仍是本机偏好。同一浏览器的标签页共用登录状态。不同人请用不同浏览器配置文件或设备。
- 本次仅更新专用 Preview 分支，保留既有 Preview，未修改 DNS、Production、数据库连接或模型密钥。回退到第三阶段单人版时受邀人将无法登录。代码回退不会清除他们的数据。

## GitHub Actions 发布

1. 在获准公开的源码分支上提交并推送，经 [Echoes CI](../../.github/workflows/ci.yml) 两项检查通过后按授权合入 `main`。测试使用临时 PG17、Chrome 和模拟上游。主线的邀请版包保留 7 天，PR 和功能分支不上传可发布包。
2. 等待 `main` 的两项检查成功。更新云端时执行 `gh workflow run preview.yml --ref main`，或在 [Actions](https://github.com/dyingcowboy/Echoes/actions/workflows/preview.yml) 选择 `main` 运行。只看差异时加 `-f dry_run=true`。包过期时先用 `gh workflow run ci.yml --ref main` 重跑检查。
3. [发布工作流](../../.github/workflows/preview.yml) 只使用当前仓库、主线和精确源码提交匹配的成功运行。验证归档摘要和文件清单，在独立索引中生成树。检测到分支变化就停止，内容相同跳过推送。仅发布任务有 Git 写权限，仅快进 `codex/echoes-preview`。不执行下载包中的程序或云端迁移。GitHub 无需保存 Vercel、Neon、读者或模型凭据。
4. 在任务摘要查看源码、前一版提交、包树和新部署提交。验证任务核对指定提交的 Vercel 回执、部署分支和固定入口匿名保护。回执超时先查 [Vercel 项目](https://vercel.com/echoes23/echoes) 和实际分支。推送已成功时可重跑验证。登录后的界面与真实 AI 效果仍需用合成账号复查。

**结构变更**　改动建表或迁移文件后发布会停止。先在一次性数据库测试，核对目标、备份和兼容性。完成云端迁移或确认变更无需迁移后，执行 `python3 deploy/phase4/package.py --schema-digest > deploy/phase4/schema.sha256`，审查并提交记录后重跑 CI。不要仅为通过发布而刷新摘要。

**主线保护**　规则集要求 GitHub Actions 的 `Echoes / local` 和 `Echoes / preview` 通过，并禁止删除或强推。要改名时先并行运行新检查，再切换必过项。外部贡献使用只读 `pull_request`，审核工作流和构建脚本后再合入。不要把部署分支合回源码。

**回退**　在发布摘要中找到前一版部署提交。单独检出最新 `codex/echoes-preview`，确认分支顶端就是待回退版本，用 `git revert --no-edit HEAD` 新增反向提交。核对 `git rev-parse 'HEAD^{tree}'` 与前一版树一致后，按发布授权只快进该分支，并重新验证 Vercel 和固定入口。手动回退后先修复或回退源码，再运行下一次发布。数据库另行核对。

## 复测

从通过本地检查的干净源码提交构建。要求项目的 Python 虚拟环境、前端依赖、Docker 的 `postgres:17-alpine`、Chrome 及前端锁文件指定的 Playwright。脚本会临时占用本机 18769 端口，使用一次性 PostgreSQL、合成账号和模拟模型，不连接云端。

```bash
bash scripts/check-ci.sh
stage=$(mktemp -d)
bash deploy/phase4/test.sh "$stage"
python3 deploy/phase4/package.py "$stage" --release
python3 -IB server/tests/preview_delivery.py "$stage"
(cd "$stage" && vercel deploy --dry --environment preview --project echoes --scope echoes23)
```

数据库迁移使用本机临时直连，运行 `PYTHONPATH=server:. .venv/bin/python -m deploy.phase4.migrate`。脚本会核对 PG17、目标分支与样文。云端使用原有池化连接。不要把包含环境变量、私人内容、原始原型或迁移脚本的目录推送至部署分支。

### 立体刊物版本核验

[部署包 de65c84](https://github.com/dyingcowboy/Echoes/commit/de65c8425472c93387c4e064442ca56f67a85e3d) · [不可变地址](https://echoes-oyww2fvmc-echoes23.vercel.app/) · [部署详情](https://vercel.com/echoes23/echoes/8mm6N4uHMiGQjdKeuVTMz9gXCEG7)。以下结果来自启用短网址前的原分支网址。

- 源码 `1e277f3`，基于立体刊物 `f9655be`。PG17 本地回归 91 项、前端回归 12 组通过。在一次性 PG17 连续执行两次迁移。模拟上游下验证邀请竞争、注册、跨账号隔离、未读上架、翻页、重登续读、思想续写与对谈、取下后仍保留进度、摘录和手记。独立验包、初访接续、手机检索和 Vercel 试构建通过。
- Neon `phase3-ai` 7 个 schema 新增 21 张表，迁移前后 56 张业务表行数一致。部署包 132 个文件，Git 树 `7d1f83f24c0e26b5cbc64c529a91261affbc9f1c`。固定入口的 HTML、JS、CSS、版画与构建结果逐字节一致。匿名访问 302，书房未登录 401，后台编选 403。
- 云端合成读者在 Chrome 390×844 下用两个公开主题各得到 5 则可读节选，未读上架没有新增足迹。另一期翻到第二则，刷新切刊后续读、归位，重新登录后两期仍在。1440×960 下验证方向键和点书脊切刊，减少动态效果时无飞行动画。临时手记已验证续写、重载和打开，并已清理。主人读取受邀人的刊物、正文均返回 404。未在真机 Safari 验收。
- 这次真实检索新增 2 笔请求，费用上界增加 ¥0.010000。共享账本累计 4,405 tokens、¥0.043004，待结算或不明 0 笔。继续复用合成账号，复测前先查看用量。

### 0.116 历史回退示例

保留上一版 [d251856](https://echoes-6vvd57p68-echoes23.vercel.app/)。切换域名需重新登录。恢复固定入口时，单独检出部署分支，核对远端仍为 `de65c84`，运行 `git revert --no-edit de65c84` 新增逆向提交。确认树为 `8cbe03dfe72610623654e4a56f6db03b631ea448` 后只快进推送 `codex/echoes-preview`。若已有更新，先重新审查差异。等待 Preview 完成并复验固定入口、登录和回读。旧版会隐藏新增的藏刊和思想轨迹。保留新增表和数据，不重置账本。
