# 回响 AI 原生工程指南

从症状找到案例，先核对成因，再选回响里能验证的最小改动。每次只需读与当前困境相关的一节。

| 眼前的困境 | 先查什么 |
| --- | --- |
| [01 文档越来越长，Codex 仍在用旧决定](#01-上下文管理) | 同一决定有几份正文，关键约束在决策时能否找到 |
| [02 测试全绿，读者却走不通](#02-验收失真) | 测试是否经过真实入口，故意给错结果时能否失败 |
| [03 修改模型或策略，页面和存储都要改](#03-职责边界) | 谁提出建议，谁校验，谁真正执行并记录 |
| [04 读者已经更正，旧判断又回来了](#04-记忆与视图) | 旧判断通过哪条历史、缓存或推荐路径进入了本次输入 |
| [05 模型偶发中断，重跑又好了](#05-模型回放) | 复现时有没有保留分片、错误位置、结束信号和模型容量 |
| [06 停止后还在写入，重试又出现重复结果](#06-任务与重试) | 当前是哪次执行，迟到结果在何处被拒绝 |
| [07 本地正常，预览白屏或缺功能](#07-交付环境) | 正在访问哪个构建，交付包里到底有什么 |
| [08 新书房正常，老读者找不到原来的摘录](#08-数据演进) | 旧数据、迁移程序、实际交付包是否一起测过 |
| [09 规则写了很多遍，同一种错误还在发生](#09-重复故障) | 能否让程序在错误发生处指出具体差异和修法 |
| [10 GitHub 上几乎全是 HTML，正式代码在哪](#10-源码与仓库展示) | 用户打开的默认分支、实际加载的模块、占体积最大的文件 |

**如何使用。** 写回响的 Codex 负责复现、修改和验证。产品里的尤利西斯负责提出解释、选材和联想。读完相关一节，先写下“在什么条件下，读者应看到什么，绝不能发生什么”。用同一个例子验证改动前后，报告未覆盖的环境。若成因不同，回到现场取证，别照搬案例。

产品决定以 [PRODUCT_CONTEXT.md](../PRODUCT_CONTEXT.md) 为准。下面的“回响”是建议的排查与验收方法，部分能力尚待实现。课程链接指向 JYY《生成式软件工程》2026 年讲义。DeepSeek Harness 的提交链接记录演变，源码链接固定在 [39163dd30f](https://github.com/deepseek-ai/deepseek-harness/commit/39163dd30f703a79079e2d2446545cff3c453738)。完整调研范围见[架构评审](ARCHITECTURE_EVOLUTION.md)。

## 01 上下文管理

**案例。** [JYY 第 2 讲](https://jyywiki.cn/GSE/2026/lect2.md)讨论怎样让关键要求靠近需要它的决策。Harness 在 [aa36b3b36b](https://github.com/deepseek-ai/deepseek-harness/commit/aa36b3b36bcb46ef3c9d37b23c3145439fd7bf1a) 提到，根目录的 `AGENTS.md` 在 50 次提交中增长到了 8,130 词。随后 [7702a33531](https://github.com/deepseek-ai/deepseek-harness/commit/7702a33531b4b9483e7c45a5f13e9162283f5b9b) 把测试、评审等细节移到专题文档。后来团队发现并发测试规则藏得太深，[cc5173f4cf](https://github.com/deepseek-ai/deepseek-harness/commit/cc5173f4cfc634559c5b3349be68da714dcc7f84) 又在测试所在目录补了简短提示，指向完整说明。

**回响。** 先查旧说法来自入口、产品上下文、历史 PRD，还是模型沿用了上轮对话。决定只在产品上下文维护，入口写明何时查什么，研究过程留在专题文档。替换旧决定前，先确认旧版可从 Git 找回。

**验证。** 让一个没有聊天记录的新会话只从 [AGENTS.md](../AGENTS.md) 出发，回答“相遇本期开放吗”“更正规则已上线吗”。两题都应能指出依据，并分清愿景、决定和实现。若找不到，先修导航。英文文档的词数上限可略过。

## 02 验收失真

**案例。** [JYY 第 11 讲](https://jyywiki.cn/GSE/2026/lect11.md)讨论如何独立判断程序的结果。Harness 在 [7a94d36c46](https://github.com/deepseek-ai/deepseek-harness/commit/7a94d36c46e4af9a894bf244bf753bb39fbbb176) 把“是否走使用者的路径、行为退化时测试会不会失败”写进评审。早期示例 [53d1ef4a74](https://github.com/deepseek-ai/deepseek-harness/commit/53d1ef4a742681c7dc7e3d070f2f445139aa7e35) 已能跑通模型、工具和持久化，后续 [217b8ec0e2](https://github.com/deepseek-ai/deepseek-harness/commit/217b8ec0e2d0413b5581cec5fe7ed9efb764e90e) 仍发现处理顺序可能让日志和实际执行的工具调用不一致。

**回响。** 以尤里卡为例。给 [generated_reply](../server/echoes/dialogue.py) 两段原文和一份合成回复。固定 `score=2`、非空联想与正文。当 `quotes` 中两句引文各自来自对应原文时，应产生候选。只把第二句改成编造的引文，普通回答仍可读，候选必须消失。不要用被测函数自己生成期望值。

**验证。** [ReplyChecks](../server/tests/test_study.py) 可查证据校验。若改的是完整体验，还要从本地对谈打开候选、给出反馈、刷新书房，确认只有主动「记下这一刻」才会新增思想。解析测试通过只能证明前一段。第三阶段云端未启用尤里卡。

## 03 职责边界

**案例。** [JYY 第 13 讲](https://jyywiki.cn/GSE/2026/lect13.md)讨论策略和机制。Harness 从服务接口 [d5a1d9bb75](https://github.com/deepseek-ai/deepseek-harness/commit/d5a1d9bb7599ce58834ac5a1073c2dbc18653451) 走到可执行示例 [53d1ef4a74](https://github.com/deepseek-ai/deepseek-harness/commit/53d1ef4a742681c7dc7e3d070f2f445139aa7e35)。读源码时对照 [LlmAdapter.stream](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/llm/llm/src/index.ts#L317) 和 [ToolsService.resolve / execute](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/core/tools/src/index.ts#L264)，分别看模型如何提供输出、工具如何被选出并交给执行器。

**回响。** 在 [editorial.py](../server/echoes/editorial.py) 中从 `compile_issue` 追到 `plan_research` 和 `select_source`，观察一次选材。换模型时查请求和响应转换，换选材偏好时查候选和排序。来源是否存在、读者是否确认、预算是否允许、结果是否能写入，由程序在执行前分别核对。

**验证。** 让模拟模型返回不存在的 `ref`，检查 `select_source` 返回 `None`，不把虚构的引用写入专题。再模拟读者读完正文、尚未确认新搜索的情形，检查外部检索调用为零。先把真正需要替换的一步做成可单独测试的函数。只有多种实现反复需要相同的切换机制时，再考虑插件化。

## 04 记忆与视图

**案例。** [JYY 第 6 讲](https://jyywiki.cn/GSE/2026/lect6.md)区分业务语义，[第 7 讲](https://jyywiki.cn/GSE/2026/lect7.md)和[第 9 讲](https://jyywiki.cn/GSE/2026/lect9.md)讨论从历史事实推导当前视图。Harness 在 [ed72b56f53](https://github.com/deepseek-ai/deepseek-harness/commit/ed72b56f534f28968f7911249910011d94f19ebc) 梳理待办、计划、目标的重复处理，[fa331c6399](https://github.com/deepseek-ai/deepseek-harness/commit/fa331c63993db918df572b003bc8e08635824e2a) 引入共用投影接口，[035a99f922](https://github.com/deepseek-ai/deepseek-harness/commit/035a99f922019aa54325cc69956409fd8d80ebbf) 补恢复样本。对照 [Session.append](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/core/session/src/index.ts#L858)、[deriveMessages](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/core/session/src/index.ts#L1079) 和 [ProjectionDefinition.apply](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/session/session-projection/src/index.ts#L83)，看记录如何按用途被选取或重建。

**回响。** D-114 已确认、待实现。用一段合成访谈构造样本，保留原文、读者的标记、AI 当时的猜测“喜欢神话改编”和读者更正“喜欢两人接话的幽默”。逐一检查[本地对谈](../server/echoes/dialogue.py)、[云端前文和其他对谈](../deploy/phase3/app.py)、[每日推荐及缓存](../server/echoes/daily.py)。云端会拼接部分历史问答，每日推荐另读画像、最近篇名和标记。即使回答听起来正确，也要检查发给模型的内容和缓存命中后的结果。

| 用同一组记录重试 | 应当看到 | 反例 |
| --- | --- | --- |
| 隔日另开对谈或生成新推荐 | 相关时采用更正后的理解 | 旧回复把“喜欢神话改编”重新带入日常输入 |
| 主动回顾这次理解变化 | 标清谁在何时猜测、谁作了更正 | 把 AI 猜错写成读者曾经改变爱好 |
| 从摘录回到原段 | 仍能看到原文中对神话的讨论 | 为排除旧推断，连带删掉原文、标记或合法关键词 |

**最小做法。** 先用现有数据和一条明确的更正关系，按用途选择可用记录。重建视图时不重复发请求、扣费或写手记。若多个功能持续需要还原任意历史时点，再评估完整事件溯源的成本。

## 05 模型回放

**案例。** Harness 在 [1a1ce734ba](https://github.com/deepseek-ai/deepseek-harness/commit/1a1ce734ba158d344c534d2e017eb0180ba99cd4) 加入响应回放，[replayEntry](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/test-support/llm-replay/src/index.ts#L956) 能模拟正常结束、输出一部分后抛错、挂起直到取消。[39c9bf3ef2](https://github.com/deepseek-ai/deepseek-harness/commit/39c9bf3ef2d617b1fd520d63b96f8179c868d811) 又补了模型上下文容量。文本相同，容量不同，应用也可能走不同的截断路径。

**回响。** 将问题缩到一段合成输入，保留分片顺序、结束原因、用量到达时机和错误位置。先看 [decode_stream](../deploy/phase3/cloud.py) 如何判定上游完成，再看 [chat](../deploy/phase3/app.py) 何时保存、何时发送 `turn`，最后核对[网页](../web/src/cloudAI.tsx)与重载后的历史。

**验证。** [StreamTests](../server/tests/test_phase3.py) 已有截断和用量顺序样本。另测两处断点。上游中断时不要把残句当作完整回复。数据库已写入但浏览器没收到确认时，先查历史再决定是否重试。回放能验证程序行为，选材是否贴切仍需用真实样本单独评判。

## 06 任务与重试

**案例。** [f899e87a1e](https://github.com/deepseek-ai/deepseek-harness/commit/f899e87a1e02d4fb09207bbaa338ff3f56d8dfaf) 记录注册和结束，[54c13688a8](https://github.com/deepseek-ai/deepseek-harness/commit/54c13688a853e78aa907ce175dbd39dd700378d8) 统一任务身份与退出顺序，[ae0da9482d](https://github.com/deepseek-ai/deepseek-harness/commit/ae0da9482dfb2ba761e0f4ec0e94cf3632aa766a) 补生命周期回放。看 [LocalJobRegistry.kill](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/jobs/jobs-local/src/index.ts#L344) 和 [settle](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/jobs/jobs-local/src/index.ts#L615)，请求停止、任务已经结束和最终结果落定有各自的判断条件。

**回响。** 先列出专题 `issue`、执行批次 `run`、外部调用和写入的时间顺序。沿 [compile_issue](../server/echoes/editorial.py) 检查 `publish` 之前的 `active(..., lock=True)` 是否在同一事务内拒绝过期批次。关闭页面只能说明客户端离开。外部请求可能已经产生费用，需要另查 [reserve / settle](../server/echoes/db.py)。

**验证。** 从[专题恢复测试](../server/tests/test_editorial.py)出发，在隔离数据库保存第一篇，暂停第二篇，重试后再让旧请求返回。第一篇仍可读，旧批次不能覆盖新结果，同一次调用只结算一次。分别核实重试新增的外部调用。先验证现有批次控制，跨进程恢复确有需要时再引入持久任务队列。

## 07 交付环境

**案例。** Harness [白屏复盘](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/docs/postmortem/0003-web-agent-gui-feedback-loop.zh.md)里，裸 Vite 返回 HTTP 200，浏览器却是白屏。Agent 又换到另一端口验收，结果无法证明用户打开的页面已更新。[cd88a339fa](https://github.com/deepseek-ai/deepseek-harness/commit/cd88a339fa885be82194e1881f49bf8be46190fe) 将验证推进到当前界面的真实操作。

**回响。** 先对照[部署说明](../deploy/README.md)，记录浏览器实际 URL、构建版本、数据环境和目标交互。[第三阶段构建脚本](../deploy/phase3/build.sh)逐个复制后端模块。若新模块只存在于源码树，本地导入可以成功，交付包仍可能缺文件。

**验证。** 在空目录生成目标包，隔离源码路径检查导入，再从目标地址完成一次操作并刷新回读。用合成资料核对目标环境允许和禁止的功能。若只验证了本地构建，报告里就保留这层范围。构建不需要发布。

## 08 数据演进

**案例。** [JYY 第 14 讲](https://jyywiki.cn/GSE/2026/lect14.md)提醒升级过程中会同时存在多种版本。Harness [d1521ea783](https://github.com/deepseek-ai/deepseek-harness/commit/d1521ea7838f19a78a9cca7b4a93622d301149bb) 增加已发布格式迁移，[bebb3fb7d3](https://github.com/deepseek-ai/deepseek-harness/commit/bebb3fb7d3c7241aa635e50257ad1dd707e28ed9) 又修正单文件运行时找不到迁移进程入口的问题。看 [workerSpawn](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/session/session-persistence-jsonl/src/migration-verifier.ts#L74) 怎样选择入口。

**回响。** 先区分“数据丢了”“定位变了”“新版读不懂”。保存一份旧版合成书房，包含相同文章的两个版本、一次双语摘录和一条手记。对照 [db.py](../server/echoes/db.py) 的版本与段落标识和[阅读测试](../server/tests/test_reading.py)，从升级前的原文和位置独立写出预期。

**验证。** 用目标交付包在副本上迁移并重启，再从书房点回摘录。原文、版本、位置、署名都要对上。重复启动不产生重复记录。若上线期间会混用新旧服务，还要测实际会出现的中间组合。只有空库成功时，旧数据兼容仍属未知。

## 09 重复故障

**案例。** [JYY 第 8 讲](https://jyywiki.cn/GSE/2026/lect8.md)讨论怎样让失败给下一轮工作提供反馈。Harness 在 [05883ff6b5](https://github.com/deepseek-ai/deepseek-harness/commit/05883ff6b51d41c45fc501bffafec07ff6004398) 记录了已有规则下仍出现的 119 处空 `catch` 违规。[verifyEmptyCatch](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/scripts/verify-empty-catch.ts#L193) 与 [基线检查](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/scripts/baseline-inventory.ts)允许先登记存量，阻止新增，修掉一项就移除例外。另一个案例 [4c8c1da8b3](https://github.com/deepseek-ai/deepseek-harness/commit/4c8c1da8b37cd35191b00888285c2d2965db4056) 用 [--check](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/scripts/gen-module-graph.ts#L175) 给出过期文件和修复命令。

**回响。** 如果预览反复漏打包，优先增加一次干净目录的导入检查。失败消息写明目标包、缺失模块、负责复制的脚本和复现步骤。若只是一次误会，补具体用例或更正入口即可。只有规则明确、反复发生且可机械判断时，才值得维护专门检查。

**验证。** 在临时副本故意漏掉一个依赖，确认检查失败且能据提示修复。若检查只比对目录清单，还需实际导入才能发现间接依赖。不要为通过检查自动扩充例外，也不要把主观的推荐质量压成格式校验。

## 10 源码与仓库展示

**案例。** 回响的[旧默认分支快照](https://github.com/dyingcowboy/Echoes/tree/ebe4ddca101ce60df0c7f7937f13e84f8b153c4b)中，15 份历史 HTML 约占 235 MB，加上原型目录后，HTML 占语言统计约 99.6%。同一提交的 [web/index.html](https://github.com/dyingcowboy/Echoes/blob/ebe4ddca101ce60df0c7f7937f13e84f8b153c4b/web/index.html) 只有 500 字节，却加载了 React 的 `main.tsx`。当时默认分支、`main` 和本地集成分支分别指向不同提交，查本地目录无法直接解释用户的页面。

**排查。** 先从用户看到的入口取证。用 `git ls-remote --symref origin HEAD` 查明默认分支和提交，在同一提交沿入口追到业务模块。再用 `git ls-tree -rl <提交> | sort -k4rn | head` 找大文件。[GitHub 的语言统计](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-repository-languages)适合看文件构成。判断功能进度还要看能否构建、交互和回读。

**验证。** 若源码已存在、原型占据绝大部分体积，用 [Linguist 路径规则](https://github.com/github-linguist/linguist/blob/main/docs/overrides.md)只排除原型 HTML，保留原件。用 `git check-attr linguist-detectable -- prototype/index.html web/index.html` 检查前者为 `unset`、后者为 `unspecified`。[回归测试](../server/tests/test_repository.py)还覆盖部署配置。若远端确实缺少模块，调整统计无济于事，须补齐源码并从干净提交重新验收。

**切换默认分支后。** 回响切换到 `main` 后，GitHub 已能读取新版书架源码，语言接口却仍返回旧分支约 250 MB 的 HTML。GitHub 会在默认分支收到推送后重新统计。核对时先查默认分支，再查统计，保留两次结果供比较。

```bash
git ls-remote --symref origin HEAD
gh api repos/dyingcowboy/Echoes/languages
```

若源码已经一致而统计仍旧，等默认分支的下一次正常推送后复查。不要为改变百分比删除原型、改写历史或排除正式代码。

## 没有匹配案例时

按 [JYY 第 10 讲](https://jyywiki.cn/GSE/2026/lect10.md)的演化视角，从一个行为或符号追踪“当初的约束、第一次实现、后续修正”。示例从回响仓库根目录执行，只读本地 Harness 仓库。目录不同可替换变量。

```bash
harness="$HOME/Dev/Learning/deepseek-harness"
git -C "$harness" log 39163dd30f --no-merges --oneline --regexp-ignore-case --grep='llm-replay'
git -C "$harness" show --stat 1a1ce734ba
git -C "$harness" show 39c9bf3ef2
git -C "$harness" grep -n 'replayEntry' 39163dd30f -- packages/test-support/llm-replay/src
```

标题只用来定位。读补丁、测试和后续提交再判断原因。回响已准备好本地虚拟环境时，可从仓库根目录运行这组离线检查，涵盖回复证据和第三阶段流协议，不访问真实模型或数据库。

```bash
env -u DATABASE_URL -u DEEPSEEK_API_KEY PYTHONPATH=server:server/tests \
  .venv/bin/python -B -m unittest test_study.ReplyChecks test_phase3.StreamTests
```

新经验值得复用时，在索引加一个症状，正文只补一则短案例。写清**什么条件下出错、依据在哪里、回响采用什么最小改动、哪个反例能证明修复、什么时候不适用**。能自动复现的行为优先留在测试里。过时的过程留给 Git。
