# 邀请制书房、立体刊物与初访

2026-12-14 · 0.116.0 · [固定入口](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/) · [本次不可变地址](https://echoes-oyww2fvmc-echoes23.vercel.app/) · [部署包 de65c84](https://github.com/dyingcowboy/Echoes/commit/de65c8425472c93387c4e064442ca56f67a85e3d) · [部署详情](https://vercel.com/echoes23/echoes/8mm6N4uHMiGQjdKeuVTMz9gXCEG7)

## 0.116 邀请版变更

在「漫游」写下主题，直接点「成刊」或先聊一句。每次使用原有的一次检索，最多选取 5 份公开材料。能提取文本时标明「检索节选」，否则保留原刊链接。未开放本机版的多轮后台编选、全文导入和影音处理。检索结果能直接读，点「保存到书架」才上架。到「书房 → 重逢 → 书架」切换封面、续读、合上归位。取下后仍能从「专题」找回，阅读足迹和手记保留。

「重逢 → 思想」可翻开布面手记、续写、回查出处和接着聊。主动从手记发起对谈时附上相关思想轨迹。从文艺卡进入对谈并主动发送时，首轮才会带入初访回答。

## 使用方式

1. 先通过 Vercel 访问保护。书房主人在「漫游 → 邀请新读者」生成一次性邀请码。请单独保管，只交给已有访问权限的受邀人。邀请码仅在生成时显示，24 小时后失效。
2. 受邀人在相同网址的登录页点「有邀请码？注册书房」。已登录的人可从「账号与退出」退出，或使用独立浏览器会话。注册成功自动登录，打开「初次见面」。
3. 可以输入作品名或手选作品，选择「挑几个答案」或「多聊两句」。点「先去漫游」跳过，以后点[开始初访问卷](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/#/welcome)补做。[我的文化画像](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/#/portrait)能翻看文艺卡。旧书房保留已完成标记。
4. 仅填写合成测试资料。生成卡片、追问和其他 AI 功能会将必要内容发送给 DeepSeek。所有读者共用原来的 ¥0.25 和 50,000 tokens 累计上限。未开放豆瓣导入、每日自动编选、尤里卡或自助找回密码。

## 数据边界

- 主人仍用仅限 Preview 的 `ECHOES_TEST_READER` 账号名和 bcrypt 摘要。旧的固定版本地址可能接受之前的凭据。既有不可变部署没有删除，旧版会话不受新版认可。
- 在 `phase3-ai` 分支上新增 `echoes_access`，保存邀请摘要、账号名、bcrypt 密码摘要、会话摘要和登录限流。邀请领取、账号绑定、会话创建使用同一事务。主人使用原有 `public` 书房，另预留 6 间独立书房。已注册的账号长期占用名额。未使用的邀请码过期后可重新发放。
- 每次请求从服务端会话确认书房，每个业务事务只查该书房的 PostgreSQL schema。未设置身份时拒绝业务查询。所有人共用受限数据库角色，隔离依赖应用绑定事务，数据库没有按用户分配独立角色。登录、限流与 AI 记账走共享表。仅用于受保护的小规模测试。
- 每间书房在原有刊物和阅读表上增加 `saved_editions`、`edition_progress` 和 `thought_entries`。新版入口启用这些表，旧版仍可读取旧表。数据库结构更新先于新版部署，不会把本机刊物带到云端。
- 手记、收藏、对谈和问卷属于各自的书房。浏览器字号、阅读模式和段落位置仍是本机偏好。同一浏览器的标签页共用登录状态。不同人请用不同浏览器配置文件或设备。
- 本次仅更新专用 Preview 分支，保留既有 Preview，未修改 DNS、Production、数据库连接或模型密钥。回退到第三阶段单人版时受邀人将无法登录。代码回退不会清除他们的数据。

## 复测

从通过本地检查的干净源码提交构建。要求项目的 Python 虚拟环境、前端依赖、Docker 的 `postgres:17-alpine`、Chrome 及前端锁文件指定的 Playwright。脚本会临时占用本机 18769 端口，使用一次性 PostgreSQL、合成账号和模拟模型，不连接云端。

```bash
bash deploy/phase4/test.sh
stage=$(mktemp -d)
bash deploy/phase4/build.sh "$stage"
.venv/bin/python -IB server/tests/preview_package.py "$stage" --phase4
NODE_PATH="$PWD/web/node_modules" node server/tests/intro-transfer.cjs "$stage/public"
NODE_PATH="$PWD/web/node_modules" node server/tests/mobile-magazine.cjs "$stage/public" --cloud
(cd "$stage" && vercel deploy --dry --environment preview --project echoes --scope echoes23)
```

数据库迁移使用本机临时直连，运行 `PYTHONPATH=server:. .venv/bin/python -m deploy.phase4.migrate`。脚本会核对 PG17、目标分支与样文。云端使用原有池化连接。不要把包含环境变量、私人内容、原始原型或迁移脚本的目录推送至部署分支。

### 本轮核验

- 源码 `1e277f3`，基于立体刊物 `f9655be`。PG17 本地回归 91 项、前端回归 12 组通过。在一次性 PG17 连续执行两次迁移。模拟上游下验证邀请竞争、注册、跨账号隔离、未读上架、翻页、重登续读、思想续写与对谈、取下后仍保留进度、摘录和手记。独立验包、初访接续、手机检索和 Vercel 试构建通过。
- Neon `phase3-ai` 7 个 schema 新增 21 张表，迁移前后 56 张业务表行数一致。部署包 132 个文件，Git 树 `7d1f83f24c0e26b5cbc64c529a91261affbc9f1c`。固定入口的 HTML、JS、CSS、版画与构建结果逐字节一致。匿名访问 302，书房未登录 401，后台编选 403。
- 云端合成读者在 Chrome 390×844 下用两个公开主题各得到 5 则可读节选，未读上架没有新增足迹。另一期翻到第二则，刷新切刊后续读、归位，重新登录后两期仍在。1440×960 下验证方向键和点书脊切刊，减少动态效果时无飞行动画。临时手记已验证续写、重载和打开，并已清理。主人读取受邀人的刊物、正文均返回 404。未在真机 Safari 验收。
- 这次真实检索新增 2 笔请求，费用上界增加 ¥0.010000。共享账本累计 4,405 tokens、¥0.043004，待结算或不明 0 笔。继续复用合成账号，复测前先查看用量。

### 回退

保留上一版 [d251856](https://echoes-6vvd57p68-echoes23.vercel.app/)。切换域名需重新登录。恢复固定入口时，单独检出部署分支，核对远端仍为 `de65c84`，运行 `git revert --no-edit de65c84` 新增逆向提交。确认树为 `8cbe03dfe72610623654e4a56f6db03b631ea448` 后只快进推送 `codex/echoes-preview`。若已有更新，先重新审查差异。等待 Preview 完成并复验固定入口、登录和回读。旧版会隐藏新增的藏刊和思想轨迹。保留新增表和数据，不重置账本。
