# 邀请制书房与初访

2026-12-14 · 0.116.0 · [固定入口](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/) · [本次不可变地址](https://echoes-6vvd57p68-echoes23.vercel.app/) · [部署包 d251856](https://github.com/dyingcowboy/Echoes/commit/d251856eff11e81f0ab99ed61f355fa391e726fc) · [部署详情](https://vercel.com/echoes23/echoes/A85Ea8kYQD3p4eiN4AUpABt34AkV)

## 0.116 邀请版变更

漫游显示「让每一次好奇都有回响」。可先聊一句，再按补充的方向检索公开资料。读者从文艺卡进入对谈并主动发送时，首轮会使用本书房的初访回答。普通对谈和后续消息不再附加初访内容。整期编刊、私人书架保存和思想轨迹维持本地范围，无需更新云端表结构。本次同步了流式解析和手机发送修复。云端仍使用原有的流式接口和共享账本。

## 使用方式

1. 先通过 Vercel 访问保护。书房主人在「漫游 → 邀请新读者」生成一次性邀请码。请单独保管，只交给已有访问权限的受邀人。邀请码仅在生成时显示，24 小时后失效。
2. 受邀人在相同网址的登录页点「有邀请码？注册书房」。已登录的人可从「账号与退出」退出，或使用独立浏览器会话。注册成功自动登录，打开「初次见面」。
3. 可以输入作品名或手选作品，选择「挑几个答案」或「多聊两句」。点「先去漫游」跳过，以后点[开始初访问卷](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/#/welcome)补做。[我的文化画像](https://echoes-git-codex-echoes-preview-echoes23.vercel.app/#/portrait)能翻看文艺卡。旧书房保留已完成标记。
4. 仅填写合成测试资料。生成卡片、追问和其他 AI 功能会将必要内容发送给 DeepSeek。所有读者共用原来的 ¥0.25 和 50,000 tokens 累计上限。未开放豆瓣导入、自动编选、尤里卡或自助找回密码。

## 数据边界

- 主人仍用仅限 Preview 的 `ECHOES_TEST_READER` 账号名和 bcrypt 摘要。旧的固定版本地址可能接受之前的凭据。既有不可变部署没有删除，旧版会话不受新版认可。
- 在 `phase3-ai` 分支上新增 `echoes_access`，保存邀请摘要、账号名、bcrypt 密码摘要、会话摘要和登录限流。邀请领取、账号绑定、会话创建使用同一事务。主人使用原有 `public` 书房，另预留 6 间独立书房。已注册的账号长期占用名额。未使用的邀请码过期后可重新发放。
- 每次请求从服务端会话确认书房，每个业务事务只查该书房的 PostgreSQL schema。未设置身份时拒绝业务查询。所有人共用受限数据库角色，隔离依赖应用绑定事务，数据库没有按用户分配独立角色。登录、限流与 AI 记账走共享表。仅用于受保护的小规模测试。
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

- 从 `bb98928` 构建，合并仓库说明与配置后用 `3e73c7b` 独立克隆复测。PG17 上 90 项后端回归无跳过，12 组前端回归通过。第四阶段一次性 PG17、重复迁移、Chrome 注册竞争和隔离用模拟模型。独立验包、初访接续及手机检索回归通过。构建包的 132 个文件与远端树 `8cbe03dfe72610623654e4a56f6db03b631ea448` 一致。
- 固定入口匿名访问 302，书房未登录时私有请求 401。升级前在 `ac59125` 注册一个合成读者，完成跳过、补做、改选、生成文艺卡和真实首轮。升级后复用这两个账号，重做问卷、重开卡片，首轮真实回复 81 个分片，退出重登和侧栏回读一致。定向检索返回 5 条。主人读取另一个账号的对谈返回 404，手记和问卷互相隔离。整期编刊接口返回 403。浏览器取得的 HTML、JS、CSS 哈希与构建包一致。
- 两版验收合计新增 5 笔请求，1,265 tokens，费用上界 ¥0.014072。共享账本累计 4,405 tokens、¥0.033004，待结算或不明 0 笔。复测前重新检查用量，优先复用合成账号。实测为桌面 Chrome 及手机视口，未做真机或真实跨日回访。

### 回退

上一版 [ac59125](https://echoes-cw7t53elo-echoes23.vercel.app/) 已保留。切换域名需重新登录。需要恢复固定入口时，单独检出最新部署分支，核对远端仍为 `d251856`，用 `git revert --no-edit d251856` 新增逆向提交。确认生成的树为 `d94b10ffc0b7be7e4ed731f97eabbbe465f4f69d` 后，只快进推送 `codex/echoes-preview`。若已有更新，先重新审查差异。等待 Preview 完成并复验固定入口、登录和回读。旧版共用同一测试库，回退不会恢复旧数据或重置账本。
