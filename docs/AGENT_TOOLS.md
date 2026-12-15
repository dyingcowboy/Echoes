# 回响 · Agent 工具与产品接口

**预读模型只能主动请求 `read_passage`。** 另外三项由应用按任务调用。两端共用预读工具和[流式对谈](../server/echoes/dialogue.py)。下列四项只读当前书房，工具本身不调用外部服务。模型拿不到数据库连接、会话凭证或通用 HTTP 客户端。见[架构边界](AGENT_ARCHITECTURE.md#后端能力怎样开放)。

| 任务 | 内部能力 | 发起方 | 可用依据与限制 |
| --- | --- | --- | --- |
| [藏刊预读](../server/echoes/preread.py) | `find_saved_items` | 应用 | 最近上架的藏刊中最多三篇不同的文字来源。模型仅见本轮编号、题名和可读范围 |
| [选段](../server/echoes/agent.py) | `read_passage` | 模型提议，应用核准 | 只接受本轮可读且未读取的编号。返回原文段号和文字或明确标识的预览。只有链接、手动粘贴的私人版本不能用作预读原段 |
| [本地对谈](../server/echoes/dialogue.py) | `recall_reading` | 应用 | 最多两篇已读材料各一段，相关手记及署名、有效修订。接续指定思想时才取该条续写 |
| 本地对谈 | `recall_conversation` | 应用 | 初访线索、当前对谈前文、相关旧问题及联想反馈。兴趣和旧提问不证明读过原文 |

## 编刊和订阅

[任务路由](../server/echoes/superagent.py)按用途绑定书房。编刊可请求模型、检索、取页和原刊核验。独立研究员只收到原问，主编用证据编号选稿。应用按当前批次核对后保存。暂停或换批次会阻止迟到结果进入目录。每日选读只可读取订阅源，访问失败和已确认无新稿分开记录。见[编刊执行与恢复](magazine/ARCHITECTURE.md)。

## 外部只读工具

两版的[每日选读](../server/echoes/bulletin.py)由应用调用 [MCP 客户端](../server/echoes/mcp_client.py)，仅允许 `read_feed({url})`。每次只传一个公开 HTTPS 地址。应用按书房从[九个起始来源和已有阅读收藏线索](../server/echoes/discovery.py)中自动选取最多四个来源，另可加入八个自选来源。主动探索全网新来源仍待开发。匹配过程不把画像、关键词、对谈、密钥或书房编号传给工具。工具只读公开内容，不登录、不下载整段音频，返回的候选不能改变权限。

本地版由后端线程启动读取。邀请版由[定时工作流](../.github/workflows/bulletin.yml)启动[受限任务](../deploy/phase4/run_bulletins.py)，只运行内置订阅服务。该任务与网页进程分开，不调用付费模型，读者无需保持在线。两版均按书房与订阅版本校验任务，停跟或暂停后丢弃迟到的旧结果。

| 来源 | 入口和范围 |
| --- | --- |
| RSS / Atom | 直接读公开 XML。接收站点首页时，[内置服务](../server/echoes/feed_server.py)按 [HTML 订阅发现规则](https://html.spec.whatwg.org/multipage/links.html#rel-alternate)选取页面头部声明的同源 HTTPS 订阅。最多再取一次，主页和订阅合计 1 MiB |
| [即刻](https://m.okjike.com/topics/553870e8e4b0cafb0a1bef68) | 支持公开圈子、个人主页。核对归属、可见性和日期。单条动态链接不能用来代替主页 |
| [小宇宙](https://www.xiaoyuzhoufm.com/podcast/6013f9f58e2f7ee375cf4216) | 支持播客、单集链接。单集先定位所属播客。仅保留公开免费节目的标题、简介、日期和原站入口 |

[平台适配](../server/echoes/channels.py)会去掉分享参数，直接读取官方公开页面。页面结构变化或来源受限时跳过，不经第三方转接，不获取账号关注列表。

仅本地版允许通过 `ECHOES_FEED_MCP` 指定操作者信任的兼容可执行文件绝对路径。该进程以本机用户权限运行。服务需支持 [MCP 2025-11-25 stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，只列出 `read_feed`，通过 `structuredContent.items` 返回包含 `url`、`title`、`publisher`、`byline`、`excerpt`、`date`、`kind` 的数组。日期采用 ISO 日期或含时区时间，类别限「文章」和「播客」。一次会话限 20 秒、1 MiB。其他外部应用和账号尚未接入。

## 产品接口

**以下路由都不直接开放给模型。** 表中操作由应用处理。登录和邀请注册可匿名发起，其余 `/api/` 请求与初访页面由[服务端会话](../server/echoes/api.py)绑定书房。书房编号由服务端确定，删除、改偏好、分享邀请和保存思想须由读者操作。

无特别标注的读取可以重查，写入先核对现状再决定是否重试。「外访」表示请求外部站点，「计费」表示可能消耗模型或检索额度。[本地版](../server/echoes/provider.py)累计上限 ¥20，[邀请版](../deploy/phase3/cloud.py)所有读者另共用 ¥20 累计上限。超时不证明操作失败，已预留的费用按[账本](../server/echoes/db.py)核对。

预读、订阅设置和翻开选读均在事务内[复核会话](../server/echoes/auth.py#L57)。邀请版核对会话摘要、有效期和服务端选定的书房编号。后台按已登记书房单独取材，不使用读者登录凭证。

### 身份与初访

| 接口 | 数据、凭据与重试 |
| --- | --- |
| `GET /health` · `GET /initial-art/{key}` · `GET /initial-visit.html` | 本地健康状态和插图可公开读取。初访页含读者记录，需登录 |
| [会话](../server/echoes/auth.py) · `POST /api/session` · `DELETE /api/session` | 登录签发会话，可更新自报 MBTI。退出撤销会话 |
| [邀请版](../server/echoes/rooms.py) · `POST /api/invitations` · `POST /api/register` | 仅主人可发邀请，重发可能占用新名额。注册核验邀请码并绑定独立书房 |
| [初访选题](../server/echoes/onboarding.py) · `POST /api/onboarding/select` | 计费。应用按读者确认的标记或已做的选择，请模型从题库挑选开场或加映题。选题不保存个人资料 |
| [初访](../server/echoes/onboarding.py) · `POST /api/onboarding/setup` · `PUT /api/profile` | 首次保存选择，同一份可重交，已完成时拒绝不同选择。个人资料另行写入 |
| [豆瓣](../server/echoes/douban.py) · `POST /api/onboarding/douban` | 外访，返回公开标记供选择，不自动保存 |
| `POST /api/onboarding/follow-up` · `POST /api/onboarding/finish` | 计费。前者生成下一问，后者生成并保存文艺卡，相同输入命中已发行的卡时复用 |

### 漫游与阅读

| [接口](../server/echoes/api.py) | 数据、凭据与重试 |
| --- | --- |
| `GET /api/library` · `GET /api/study/topics` · `GET /api/budget` | 读书房索引、已读主题和本地额度记录。模型无权读取整库或改预算 |
| `POST /api/issues` · `GET /api/issues/{issue}` | [手动编刊](../server/echoes/editorial.py)可外访、计费。按问题、起点、前问及品味复用刊号，凭刊号查进度与已核实来源 |
| `POST /api/issues/{issue}/{operation}` · `POST /api/daily` | 暂停或恢复已有任务，恢复可计费。旧版[按请求编刊](../server/echoes/daily.py)可能外访、计费。两版首页的每日选读均不调用此接口 |
| `GET /api/bulletin/settings` · `PUT /api/bulletin/settings` | 读取自动跟踪名单、自选来源、关键词及停跟项。只按当前版本保存读者修改，自动名单由服务端计算。后台外访，首页只读已备好的封面 |
| `POST /api/bulletin/{token}/open` | 核对当前推荐后，把该期写入往期。重复翻开返回同一刊号，失效后回漫游刷新 |
| `PUT /api/issues/{issue}/shelf` · `DELETE /api/issues/{issue}/shelf` | 依刊号上架或取下。上架要求已有核实材料，重复上架不改时间 |
| `POST /api/import` · `POST /api/import/text` · `GET /api/articles/{revision}` | 链接导入会外访，补取预览可计费。粘贴导入保留私人来源标识。按版本回查原段和可读范围 |
| `PUT /api/visits/{paragraph}` · `DELETE /api/visits/{paragraph}` | 写足迹，可更新刊内进度。撤回还会移除对应标记、问题和陈列，不能由预读触发 |
| `PUT /api/marks/{paragraph}` · `DELETE /api/marks/{paragraph}` | 按段落设置或清除标记，取消标记保留足迹 |
| `POST /api/translations/{paragraph}` | 按段落读取缓存，未命中才调用模型计费并保存译文 |
| `PUT /api/room/decor` · `PUT /api/room/{spot}/{paragraph}` · `DELETE /api/room/{spot}` | 保存布置，摆放已读原段或撤下。位置冲突先刷新 |

### 对谈、预读与思想

| [接口](../server/echoes/dialogue.py) | 数据、凭据与重试 |
| --- | --- |
| `POST /api/dialogue/recall` · `GET /api/dialogue/{turn}` | 只读相关段落和手记，或按轮次查已存对谈与出处 |
| `POST /api/dialogue` | 对谈可流式回复，计费。应用保存完整回复与引用，可记录关联段落的提问。断线先查历史 |
| `PUT /api/dialogue/{turn}/feedback` · `PUT /api/dialogue/{turn}/keep` | 更新联想反馈或主动收藏有依据的联想。已收藏时返回原手记编号 |
| [预读](../server/echoes/preread.py) · `GET /api/pre-read` · `PUT /api/pre-read` | 读写平时的选法，修改或清除须匹配当前版本 |
| `POST /api/pre-read` · `POST /api/pre-read/source` | 点「挑一段」才触发预读，最多四次模型请求，登记请求编号后拒绝重复提交。邀请版按 `preread` 计费，每次输入上限 48 KiB，输出上限 180 tokens。回查核对同一请求、选法版本、在架来源、原文版本和段落，不计费、不写足迹 |
| `POST /api/pre-read/feedback` · `PUT /api/pre-read/learning` | 每份有效选段回执只接受一次明确反馈。按版本暂停、恢复或遗忘所学。均不调用模型 |
| `PUT /api/notes/{note}` · `DELETE /api/notes/{note}` · `PUT /api/thoughts/{key}` | 按编号保存、删除手记，或修订思想与个人补记 |
| `GET /api/thoughts/{key}/trail` · `POST /api/thoughts/{key}/trail` | 读写续写记录。同一条目编号可重交相同内容，冲突时重新读取 |
| `GET /api/wiki` · `GET /api/wiki/{article}` · `PUT /api/wiki/{article}` · `DELETE /api/wiki/{article}` | 按文章查已读依据与变更。修订、撤回都会追加版本，不自动重放 |

### 影音与预览版

| 接口 | 数据、凭据与重试 |
| --- | --- |
| [影音](../server/echoes/media.py) · `POST /api/media/resolve` · `POST /api/media/subtitles` | 前者外访解析来源，后者本地解析字幕。无时间轴时无片段依据 |
| `POST /api/media/translate` | 按编号返回字幕译文，重复提交可再次计费 |
| `PUT /api/media` · `GET /api/media/{key}` · `DELETE /api/media/{key}` | 按链接保存影音，按编号回查或删除。重存可更新已有时间轴 |
| [邀请账本](../deploy/phase4/app.py) · `GET /api/ai/usage` | 读共享用量。旧版流式请求由公共 API 转到同一对谈实现 |
| `POST /api/roam/search` · `POST /api/roam/sample` | 检索或抓取固定样文可计费。邀请版可写入检索刊物，重试前先查往期 |

部署时由[邀请入口](../deploy/phase4/app.py)限制可访问的路径。预读、反馈学习与每日选读已在本地个人版和邀请版开放，旧基础版和单人 AI 预览版未开放。
