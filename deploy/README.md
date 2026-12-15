# 回响的开发与部署

## Git 分支预览

| 使用场景 | 入口 | 何时更新 |
| --- | --- | --- |
| 本地开发 | `bash scripts/dev-local.sh dev`，打开 http://127.0.0.1:5173 | 保存后热更新，临时数据库随进程结束清空 |
| 日常阅读 | 双击[启动回响.command](../启动回响.command) | 启动当前本地版本，使用个人书房 |
| 手机试用 | 从对应提交的 Vercel 状态打开受保护 Preview | 经授权推送 `codex/*` 源码分支 |
| 正式使用 | [回响](https://echoesroom.vercel.app/) · [书房](https://echoesroom.vercel.app/#/study) | 经授权推送 `main` 触发 Production |

**只想预览就停在开发分支。** 旧提交标题中的 `[preview-only]` 已停用，不再有跳过正式发布的作用。旧工作树先获取最新主线，核对[部署配置](../vercel.json)和目标分支，再决定是否推送。不要向历史部署包分支推源码。

开发分支与主线均由 [Vercel Git 集成](https://vercel.com/docs/git)直接构建，复用[同一入口](../app.py)。正式站可[游客尝鲜](https://echoesroom.vercel.app/#/guest)，注册长期书房需邀请码。Preview 还有 Vercel 访问保护。云端两个环境共用邀请库和共享预算，只推可信代码，只用合成测试资料。个人库和私人配置留在本机。

## 发布和验收

1. 按[开发流程](../docs/WORKFLOW.md#从改动到上线)验收候选提交。主线推送会立即触发部署，发布前在任务分支完成检查。
2. [Echoes CI](../.github/workflows/ci.yml) 按[变更范围](../docs/WORKFLOW.md#分级验收)检查，完整回归使用两个临时数据库。主线的 Ready to try 独立确认部署回执和正式域名版本。仅主线推送在两项检查通过后运行 `Verify Production`，读取同一次 CI 验过的静态文件和版本号。CI 不提交代码、不更新 Git 分支、不运行云端迁移。
3. 先看 Vercel 的部署回执，再确认固定域名实际运行的环境、源码和资源，最后看合成账号登录、手记写入、回读、删除和退出结果。用 `bash scripts/versions.sh` 核对版本。预览保护的跳转不能证明登录后的功能正常。
4. 失败时先停后续发布，按[恢复步骤](../docs/RELEASE_SAFETY.md)处理。代码恢复不会撤销数据写入。

[邀请版运行、权限和迁移](phase4/README.md) · [本地与邀请版的差异](../docs/PRODUCT_PARITY.md)

## 历史方案

早期演示、单独推包和暂停中的上海单机迁移步骤见[历史部署记录](https://github.com/dyingcowboy/Echoes/blob/9a2bb4fd1258a04b19675c7aeddca6a513e7b0ae/deploy/README.md)。现行开发和上线不依赖这些步骤。
