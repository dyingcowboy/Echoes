# 回响的本地与邀请环境

审查基线为 `4767dfe`。两端指本地私人书房和邀请书房（Production 和受保护 Preview）。数据、登录身份和实际选材各自独立。

| 范围 | 原差异 | 归类 | 统一方案或保留理由 |
| --- | --- | --- | --- |
| 首页、每日选读、续读 | 两个首页，两种检索请求，120 与 500 字 | 统一业务 | 同一个 Roam、500 字、同一编刊接口。每日封面、往期荐读和常设刊共用 |
| 初访、分享与接续 | 邀请环境单独组装初访对谈 | 统一业务 | 题库、画像、首轮上下文与回查共用。插画一个由本地服务响应，一个预先生成静态文件 |
| 阅读、影音、手记、书架、重逢 | 追问和导入在云端隐藏，播放器曾返回测试内容 | 统一业务 | 同一个阅读器、字幕导入和翻译、上架与进度记录。外部字幕的可用性取决于平台和运行时工具 |
| 编刊、全文与任务 | 单独的搜索入口、编刊提示词、影音过滤、旧节选复用 | 统一业务 | 统一问题、原刊核对、许可、去重和状态。只在明确要求时选择影音 |
| 对谈、记忆、尤里卡、预读与个人技能 | 邀请环境另组提示词、召回与流式保存 | 统一业务 | 共用 dialogue、runtime、preread、memory 和 skills，保存前核对会话及证据 |
| 数据与权限 | 书房各有表，部分表无业务写权限 | 基础设施 | 复用 schema.sql、study.sql 与模块迁移。本地单用户，云端按会话选择 schema，另有邀请、调度和共享账本 |
| 运行与额度 | 本地进程、云端函数和每日调度 | 基础设施 | 云端按书房分段续跑，定时任务只读必要列。本地后台线程、云端独立任务均调用 bulletin。两套 ¥20 账本互不相通 |
| 构建与发布 | 本地可能复用旧服务，部署分支只保存包，原发布仅检查 Vercel 状态和 302 | 基础设施 | 同一构建命令，核查源码版本、投递包与线上登录后的业务响应 |
| 早期试读、phase2 与 phase3 | 旧样文、试验检索和旧提示词进入正式程序 | 历史实现 | 独立试读保留只读样文。阶段二、三的旧页面和旧服务只从固定 Git 版本复建，不参与当前发布 |
| 旧标签页与早期每日三选 | 旧请求路径仍可能有调用方 | 历史实现 | 旧编刊、对谈请求转到共用实现。旧 /api/daily 不供正式首页调用，不额外开放后台任务 |

## 如何判断一次修改会同时生效

- 运行 `bash deploy/phase4/test.sh`。两次构建的正式 Web 文件必须逐字节相同。初访插画分别走本地资源接口和预生成静态资源，浏览器检查实际解码。共同旅程连接两个独立临时数据库，覆盖初访、编刊、原刊、上架续读、流式对谈、手记、回查、预读反馈、每日选读与重新登录。邀请环境另验注册竞争、隔离与函数中断续跑。
- 单处改动实验曾只改 `server/echoes/editorial.py` 中《夜航三帖》的问题，两次实际回读都得到新问题。实验文本已还原。[发布演练](../server/tests/preview_delivery.py)还会在一次性仓库加入新业务模块，确认漏打包时发布失败。
- [本地开发](WORKFLOW.md#本地开发和版本管理)使用框架自己的开发服务。[Vercel 开发说明](https://vercel.com/docs/cli/dev)和[环境划分](https://vercel.com/docs/deployments/environments)说明了本地开发与 Preview 的边界。个人配置不传到 Vercel，开发模式只用临时数据。
- [Git 集成](https://vercel.com/docs/git/vercel-for-github)为主线构建 Production，为 `codex/*` 构建受保护 Preview。源码 SHA 写入包，部署包提交和部署地址来自 [Vercel 系统变量](https://vercel.com/docs/environment-variables/system-environment-variables)。主线发布使用 [Trusted Sources](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources) 和[分支受限环境](https://docs.github.com/en/rest/deployments/environments)。实际流程见[发布与回退](../deploy/phase4/README.md#github-actions-发布)。
