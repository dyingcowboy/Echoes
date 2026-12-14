# 回响（Echoes）初步调研

2026-12-10 · 第一轮需求探索 · 仅依据发起人描述、公开原文和产品官方资料。下列链接均于当日查阅。未登录实测，未访谈外部用户，未测算市场规模。

## 1. 什么值得再读

轩石平时在 ChatGPT 找访谈，另开终端取得可用原文，下载后交给 AI 翻译。切换工具和资料分散是已知困难。这一轮补充了两条线索。

- **科恩兄弟谈《奥德赛》**。他记住了兄弟俩说没读过原著，也喜欢他们接受采访时诙谐的表达。仅保存事实摘要会丢失一部分阅读价值。
- **麦卡锡谈文学写作**。吸引他的是描述本身。他更希望把材料放进产品，让 Agent 去发现。不据此推断他有一次失败的搜索经历，或有写作、引用、学习打卡的需要。具体文章及原话尚未确定。

**后续澄清**　发起人希望有明确兴趣时直接搜索，读完后看到不同去向，无明确问题时收到一条「今日发现」。重温旧片段只是其中一种体验。具体决定见[产品上下文](../PRODUCT_CONTEXT.md)第 4–6 节。尚无证据表明他人也有这些偏好。

### 一个可以实际比较的例子

| 材料 | 原文中发生了什么 | 对设计的启发（推断） |
| --- | --- | --- |
| [Paul Fischer，Dark Horizons 网页所示日期 2005-12-22](https://www.darkhorizons.com/coen-brothers-for-o-brother-where-art-thou/) | 乔尔先讲三个逃犯和回家的故事，伊桑插话说没读过原著，接着提漫画版和独眼巨人。文章用叙述串起引语。 | 若只摘一句，铺垫和插话就会分离。必须允许从片段读回上下文，不宜把记者叙述改写为现场提问。 |
| [Terry Gross，Fresh Air，2013-12-17](https://freshairarchive.org/segments/coen-bros-writing-lebowski-and-literally-herding-cats) | 主持人问荷马的影响，兄弟俩拿已经拍了两版、还计划读书来打趣。文字稿记录了笑声。 | 可用作另一篇相关材料。按原稿保留说话人标识，不能把只署 COEN 的发言强分给某一人。 |

第二篇是本次调研找到的对照材料，未确认轩石此前读过。两处都能证明他们这样说过，玩笑本身不足以证实阅读史。这个例子同时能检验翻译对语气的处理、重复信息是否值得再看，以及用户更喜欢重读还是发现新材料。

## 2. 从找到文章到再次遇见它

每行用同一任务对照。中列记录官方说明或用户自述，右列为助手推断及待测问题。文档未说明的能力保持未知。

| 路径 | 读者实际可以怎么走 | 还需付出什么，如何验证 |
| --- | --- | --- |
| 现有流程，ChatGPT + 终端 + 文件 | [联网搜索](https://help.openai.com/en/articles/9237897-chatgpt-search)找出处，另行获取和翻译，日后可按标题或消息里的词[搜聊天](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt)。终端部分来自用户自述。 | 无需迁移。记录一次从链接到开始对照阅读的切换次数。聊天命中后还要看原文、译文是否在一起。 |
| 搜索 + 沉浸式翻译 + Obsidian | 在可访问网页切换[双语对照](https://immersivetranslate.com/en/docs/features/webpage/)，用 [Web Clipper](https://obsidian.md/help/web-clipper) 将[划线](https://obsidian.md/help/web-clipper/highlight)或正文保存到本地笔记，写下感想，再用[笔记搜索](https://obsidian.md/help/plugins/search)回查。 | 可保留原有笔记习惯。实际剪藏时要检查能否同时保住双语、段落顺序和来源。用户若不愿手工选段，这一步就值得比较。 |
| Cubox | [收藏链接](https://help.cubox.pro/)后可读文章、[标注和记笔记](https://help.cubox.pro/reader/9183/)。[Pro+AI](https://cubox.pro/pricing/)列出全文翻译、对照阅读、标注和检索，标价 ¥198/年，每月 2500 AI 积分。[快速查找、正文及标注搜索](https://help.cubox.pro/manage/search/)有不同入口。 | 优先对照从收藏到阅读的整条流程。要实测中文大意能否命中英文段落、长文的积分消耗、未划线的段落如何再出现。 |
| Readwise Reader + Highlights | [网页、RSS 等进入 Reader](https://readwise.io/read)，边读边批注，用 [Ghostreader](https://docs.readwise.io/reader/guides/ghostreader/overview) 翻译选段，划线可[同步到笔记工具](https://docs.readwise.io/reader/docs/faqs/exporting)。[合并套餐](https://readwise.io/pricing)年付折合每月 9.99 美元，含全文搜索。 | 已有划线库时便于延续。选段翻译和整篇对照阅读需分开测。对照下文的每日回顾，观察读者是否愿意事先选择片段。 |
| Raindrop.io | 保存书签，添加[高亮和批注](https://help.raindrop.io/highlights)，从[统一搜索框](https://help.raindrop.io/using-search)找回来。[Pro](https://raindrop.io/pro)含网页存档及全文检索。 | 用于验证留住网页本身是否已经足够。旧书签能否恢复正文取决于可访问内容，另测中文笔记与外文正文的查找。 |
| Google NotebookLM（帮助页现显示 Gemini Notebook） | [按问题发现来源或导入 URL](https://support.google.com/notebooklm/answer/16215270)，[回答可点引用回原段，另存为带引用的笔记](https://support.google.com/gemininotebook/answer/16179559)。普通网页导入只读文本，不支持付费墙网页。 | 适合检验有问题时追读多篇来源。需要选定资料范围，核对引文是否包含前面的提问与后面的接话。 |
| Are.na | 把链接、文件或文字存为 [Block](https://help.are.na/docs/getting-started/blocks)，同一条可接到多个频道，例如电影改编和创作者的幽默。 | 旧材料能在不同兴趣下被看到。试着给一段话找两个归属，观察这种手工整理是否有趣、是否愿意重复。 |

价格只用于比较对应路径的付费条件，未核验不同地区、折扣及最终结算价。上述路径不保证任意网页能导入，测试用公开可读或用户有权使用的材料。区分原文、译文、AI 解释和个人想法。

## 3. 没有主动搜索时，谁来挑内容

| 已有机制 | 用户先做什么 | 再次出现的原因 |
| --- | --- | --- |
| [Cubox 精彩标注回顾](https://help.cubox.pro/adv/a3ad/) | 标注后在支持的设备开启提醒 | 按设置回顾标注，手表端可刷新随机高亮 |
| [Readwise Daily Review](https://docs.readwise.io/highlights/docs/faqs/reviewing-highlights) | 留下划线，可按资料类型或单篇调整频率 | 到回顾时间，旧划线重新出现 |
| [mymind 的随机浏览设计](https://marketing.mymind.com/its-live-a-serendipitous-way-to-browse-your-mind) | 保存卡片，主动打开浏览入口 | 随机展示已存内容，可选择留或忘。依据 2022 年发布说明，现版入口未核验 |
| [Recall Augmented Browsing](https://www.recall.it/) | 先存资料，之后浏览网页 | 产品提取关键词建立关联，浏览时让相关旧内容再次出现 |

**关于重温旧文的局部假设**　收藏、翻译、定时回顾和浏览时联想都已有参照。现在值得测的是用户只保存整篇时，系统能否选出他愿意读的具体话语，并保留表达的趣味。若随机呈现旧收藏同样令人满意，复杂的自动筛选就缺少依据。没有证据证明上述产品一定做不到这件事。

## 4. 首批验证对象与口径（2026-12-10 更新）

用户指定先用影视验证。招募约 8–12 位能复述最近一个月观影后主动找导演访谈、深度影评或外语原文经历的人，按自然人去重。看外语原文是可能的行为，不设为必要条件。记录是否标记、原有工具、跨语言经历和中断点，尽量覆盖各类习惯。主对照为 Cubox 与 ChatGPT 加自行翻译、收藏。

**修订记录。** 原先提出的中国大陆、每月两次外语长文且至少保存一次、两组各 2–3 人，只是早期跨语言假设。它漏掉会主动追读中文材料或从来不做收藏的人，本次不采用。地区不额外设限。公开平台数字仅作竞品和渠道参考，目标人数未知。招募样本不用于外推市场规模。

## 5. 下一轮的验证建议（未经确认）

首轮资料主要覆盖文章读入、收藏和回顾，尚不能判断现有工具能否满足「让一次好奇有下文」。首批用户已确定，建议按各自近期实际追读经历备料。对照方案和观察表见 [PRD 第 7 节](PRD.md)。

| 场景 | 可以观察的行为 | 仍需核实的原因 |
| --- | --- | --- |
| 产生好奇 | 复盘从想到问题到选中第一份材料的经过，与现有搜索方式对照 | 出处和一句推荐理由是否足以帮助选择 |
| 亲自阅读 | 用同一篇公开访谈比较现有流程、双语剪藏和 Cubox，记录切换次数及能否回到标记前后 | 省下获取和翻译的时间，是否也保住了原话的语气 |
| 读完想继续 | 用同一篇影评给出几个不同去向，允许直接结束 | 是获得了新的理解、想留待以后，还是没有合适的材料 |
| 无明确问题 | 展示一条有具体理由的推荐和对应材料，允许跳过 | 哪一点让人愿意了解它，推荐依据是否符合本人兴趣 |

建议在结束时记录用户能否说出一项具体收获，后续再观察能否从保存的材料接着探索。点击和停留时间本身不足以说明收获。以上均为待验证的方案，尚无实测结果。


## 6. 影视 Demo 来源核对（2026-12-10）

这些资料提供可回查的出处。预览中的中文标题为导读标题，英文导读、译文、插图及问题均为演示编写，原话短摘单列。收录来源不代表取得原刊全文授权。

| 对应位置 | 可核对资料 | 使用范围与限制 |
| --- | --- | --- |
| 主访谈 | [Terry Gross · Fresh Air，2013](https://freshairarchive.org/segments/coen-bros-writing-lebowski-and-literally-herding-cats) | 文字稿谈唱片封面里的猫、《奥德赛》与两人一起写作。独立创作是本次选段主题，筹款过程来自另一篇口述 |
| 文学改编 | [Paul Fischer · Dark Horizons，网页标注 2005](https://www.darkhorizons.com/coen-brothers-for-o-brother-where-art-thou/) | 乔尔讲逃犯和回家的故事，伊桑插话；页面日期不等于采访时间 |
| 独立制作 | [How we made Blood Simple · The Guardian，2017](https://www.theguardian.com/film/2017/nov/06/how-we-made-blood-simple-coen-brothers-barry-sonnenfeld) | 摄影师 Barry Sonnenfeld 回忆预告片和向潜在投资人放映的经历 |
| 影评 | [Nate Chinen · Criterion，2020](https://www.criterion.com/current/posts/7033-the-valedictory-anthem-that-takes-us-inside-inside-llewyn-davis) | 试唱的选曲、主人公的自我评价与猫的解读。区分评论者的看法和主创原话 |
| 今日发现 | [Amy Taubin · Film Comment，2016](https://www.filmcomment.com/article/jim-jarmusch-paterson-gimme-danger-interview/) | 贾木许谈诗、分行和日常细节；另见 [RogerEbert.com 对公交司机和一周生活的介绍](https://www.rogerebert.com/festivals/ciff-2016-paterson) |
| 仅预览 | [Criterion · Inside Llewyn Davis 影片页](https://www.criterion.com/films/28721-inside-llewyn-davis) | 只展示链接与片目简介，用于模拟正文未导入，不表示该网站有付费墙 |

目前只能检验两组预置追问能否被分辨、能否带人进入下一篇。未验证模型能自动选出好问题、其他影片也能走通或真实用户愿意回来。

## 7. 初访怎样让读者说出自己的理解（2026-12-12）

- **第一问从哪里起。** McAdams 的人生故事访谈在「关键场景」一节请当事人选一个具体时刻，说说发生了什么、当时怎么想，再由本人解释为什么记得它。这个访谈方法可以借到书影音初访里，让读者先挑还记得的一句话、一个镜头或一段声音。手册没有比较具体和抽象两种开场的效果。[McAdams，2007，访谈手册 B 节](https://cpb-us-e1.wpmucdn.com/sites.northwestern.edu/dist/4/3901/files/2020/11/The-Life-Story-Interview-II-2007.pdf#page=2)
- **第二问接住什么。** Weger 等让 115 名大学生与受训者交谈。对方用自己的话复述、适时请人多说一点时，说话者比收到建议或简单应答时更感到被理解。实验测的是真人交谈中的感受。回响可以试着沿读者刚用的一个词问下去，让读者补充或纠正尤利西斯的理解。[Weger 等，2014，初次交流实验](https://doi.org/10.1080/10904018.2013.813234)
- **什么时候该收住。** NORC 将 1,200 人随机分到有、无 AI 追问的网络问卷组。对一道公共议题，追问让回答更具体，也让受访者给出更多解释。但追问组有更多人中途退出，手机组未观察到回答质量改善。书影音闲聊的体验仍要单独试读。[NORC，2024，AI 追问实验](https://www.norc.org/research/library/generative-ai-can-enhance-survey-interviews.html)

**《你可以看到一切》试读稿**　以下是虚构的两条对话，用来比较问法。作品标记为「看过」时，尤利西斯先问「如果碰上一个也看过这部片的朋友，你最想跟他聊起哪一刻？」读者可以直接写。想点一下再开口时，可选「我一直记得……」「我有点没想通……」，也能换一部。只有「想看」标记时，从「当时是什么让你把它存进想看？」聊起。

| 假设读者先说 | 尤利西斯接着问 | 读者可能说出的下一句 |
| --- | --- | --- |
| 我有一处笑了，笑完又有点不好意思。 | 你说「不好意思」，那一下你在顾虑什么？ | 我好像在拿别人的生活当笑料。可我又觉得，是这部片先把我逗笑的。 |
| 我看完把预告又看了一遍。 | 第二遍看预告时，你在找什么？ | 我想知道，我最早是从哪一刻开始相信她的。 |

如果读者第一句已经讲清了意思，就让他收在这里。拟在揭卡前请读者挑一句愿意留下的话，也可改写。卡背的问候可以接着这句话写。自报 MBTI 留作背景，选择追问时以眼前这句话为准。

**手机试读（待做）**　请读者自选一部最近想聊的作品，在手机聊天框里试两轮，随时可以停。保留两句提问和读者原话，标出哪处细节最先由读者提出、追问后有没有出现读者自己的解释或纠正。结束时请读者指出哪一句还想接着聊，或者从哪一句开始只想完成问答。如果读者只是重复题目给的解释，就改写那句再试。

## 8. 回响适合谁，读者还会选谁（2026-12-12）

**定位**　回响是一间为读者选原文、也留得住读后想法的私人书房。首批对象是看完电影还会去找导演访谈、影评或原著的人。这个习惯也会出现在读完小说、对某个创作者起了好奇的时候。影视是已经确定的首个验证场景，兴趣可以跨作品和领域。[已确认的产品方向](../PRODUCT_CONTEXT.md) · [Web 0.24 PRD](../releases/0.24/Echoes-PRD-0.24.md)

**给读者的介绍稿**

> 看完《帕特森》，你还惦记着那个每天开公交、空下来就写诗的人。贾木许怎么会想到拍他？把这个问题交给回响，黑猫尤利西斯会替你找来导演访谈和相关原文。你可以对照中文读导演怎么说，也可以把自己的想法写在那句话旁边。等哪天又想起这部电影，回书房就能翻回那一段，接着上次的念头往下读。

这个问题确有可读的原刊。贾木许在采访中还谈到诗人威廉·卡洛斯·威廉斯本职做儿科医生，读者自然有了下一条线索。这是介绍产品的场景举例。试用版另用真实材料核过六期专题的 12 条引文，并实际走通过服务重启后用两个词找回原段、译文和同一条手记。隔数天自发回访仍待观察。[《Film Comment》导演访谈](https://www.filmcomment.com/article/jim-jarmusch-paterson-gimme-danger-interview/) · [个人试用验收](../releases/0.24/Echoes-Personal-Trial.md)

### 同一位读者还会选谁

本轮核对产品方公开的功能与使用说明，尚未登录做同题实测。下表的对照重点是对读者选择的推断。

| 产品 | 读者已经可以做什么 | 与回响相遇的时刻 |
| --- | --- | --- |
| Cubox | 收藏外文网页，全文双语对照并标注，还能向阅读库提问。[套餐功能](https://cubox.pro/pricing/) · [阅读库问答](https://help.cubox.pro/reader/1f37/) | 手上已有一篇访谈时，它是直接的阅读替代。对习惯先问 AI 的读者，「联网找访谈＋存进 Cubox」还能覆盖发现这一步。 |
| Readwise Reader | Web 和桌面端的 Global Ghostreader 可以跨库查段落，预览引用原句，点击跳回正文的确切位置，也支持选段翻译。[全库问答和原段定位](https://docs.readwise.io/reader/guides/ghostreader/global) | 读过很多文章后，谁能帮人把一段话连同当时的想法再找出来？已有 Reader 资料库的人已有明确选择。 |
| Gemini Notebook（原 NotebookLM） | 可以从一个问题搜索网络来源、逐项选入笔记本，围绕这些资料提问并点击引用回到上下文。[发现来源](https://support.google.com/gemininotebook/answer/16215270) · [回查引文](https://support.google.com/gemininotebook/answer/16179559) | 读者只有问题、手头还没有链接时，它已经可以开题。最值得对照的是两个产品挑出的第一篇，读者更想读哪篇、为什么。 |
| 得到大脑（原 Get 笔记） | 小步可以搜索全网或个人笔记。「发芽」从一条记录联系到书、人物和案例，读者能继续追问。[小步的搜索范围](https://doc.biji.com/docs/EAypw2rbei5lcWklewQcpzkEnmb) · [发芽报告](https://doc.biji.com/docs/Qumdwdxbjiu6MikPPz9c3SKznBc/) | 读到一句话想起另一部作品时，「尤里卡时刻」已有直接对照。要看两处原文是否真能放在一起读，以及读者是否愿意留下自己的判断。 |
| Recall | 对话能同时查询收藏与网络。浏览网页时，扩展也能标出与旧资料相关的词，读者悬停便可查看联系。[问答范围](https://docs.recall.it/deep-dives/chat/overview) · [浏览时遇见旧资料](https://docs.recall.it/use-cases/workflow/ai-extension) | 在新文章里重新遇见旧材料，已经有可用做法。回响要验证哪一种联系值得读者停下，看回两处上下文。 |
| 腾讯 ima | 可以从知识库广场发现资料，把网页、公众号文章和文件收入自己的知识库，摘录笔记、围绕文档问答。PDF 支持对照翻译。[腾讯发布的产品说明](https://apps.apple.com/cn/app/id6737188438) | 当读者想把围绕一个话题搜集到的材料放在一起、以后再问时，已有中文工具可以满足这项需求。 |

**读者原有的习惯**　电影散场后，豆瓣能满足发现书影音、找同好讨论的兴趣。想读导演本人怎么说，现有的 ChatGPT 搜索可以给出处，Projects 可以把聊天和文件放在同一处接着用。发起人已经有「搜访谈、翻译、留文件」的习惯。做对照时应让读者用自己惯用的这一套。[豆瓣产品页](https://www.douban.com/doubanapp/) · [ChatGPT 搜索](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt) · [ChatGPT Projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) · [发起人的现有流程](../PRODUCT_CONTEXT.md)

**竞争判断，待验证**　回响值得争取的是两个时刻。第一次，读者只带来一个问题，回响能否挑到一篇让他愿意自己读下去的原文。第二次，当另一部作品让他想起上次的阅读，他能否在没有事先整理的情况下找回那句话，顺手补上一句新想法。可以让近期主动追读过的读者带自己的问题来，先观察选了哪篇、有没有接着读。隔几天再看回查，同时区分约定的复测与自发回访。两者分别检验选材质量和积累的价值。

## 9. 向阳乔木的项目，哪些适合漫游（2026-12-14 查阅）

**先试编排顺序，再试阅读器。** 读者从一个问题进来，第一篇要有一处让人想亲自读的原话，下一篇要让人看到刚才看不见的东西。最值得借的是声渡把导读和原声连起来的办法，以及乔木剪藏让读者随时搁笔、回来续写的细节。

[项目页](https://www.qiaomu.ai/projects/)列出 131 项。通览目录后选看官网、单集和公开仓库，未逐款安装或实测播放。对照表左侧是公开资料，右侧是建议。试刊和建议均未写入产品决定。

### 一本杂志怎么从问题长出来

[回响的编选](../server/echoes/editorial.py#L83-L96)对开放问题优先找图文、视频、音频各一份，读者指定范围时以指定为准。已有[引文核对与导语](../server/echoes/editorial.py#L388-L473)，[专题页](../web/src/roam.tsx#L91-L174)按来源逐张列出入选理由和入口。现在容易看出每份材料有什么，较难看出为什么值得接着读下一份。

| 参考项目与依据 | 回响可以怎么试 |
| --- | --- |
| [声渡的导读](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/src/lib/ai.ts#L834-L854)挑具体话题和起点。[特稿](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/src/lib/ai.ts#L481-L505)另从现场细节起笔，用小标题递进，引用保留说话人和时间。 | 借单集的编排法做多来源专题。先从已核过的片段挑开场，再找能让人亲眼验证或提出不同看法的下一份。AI 写两篇之间的一句引导，原作者的文字保留原貌。 |
| [张小珺访谈第 157 期](https://zhangxiaojun.qiaomu.ai/ep/6afd12c6a4a79edf137afd61.html)分列节目 2 小时 44 分与精读 21 分钟，小标题旁标出原声时间。[Lex 第 506 期](https://lex.qiaomu.ai/ep/daniel-kokotajlo/)把中文改写与英文文稿分开。 | 在本期目录直接说清要花多久、能读到什么。把[声渡的可点击时间](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/src/components/Markdown.tsx#L35-L57)用在尤利西斯的推荐和回答里。只取已核对的字幕起点，[播放器](../web/src/media.tsx#L47-L80)支持时才显示跳播。 |
| [HackerURLs](https://hackerurls.qiaomu.ai/)把同一链接相隔一年以上多次登上首页当作筛选线索。[细品 Sip](https://sip.qiaomu.ai/)的随机漫步一次只带回一条收藏，可往回翻。 | 首次来访时，可把不同年代的访谈反复提到的同一作品列为候选，核对是否只是转载。已有收藏时，可从中选一段与本期有关的旧材料，说明联系。未读的标「收藏中」，预读不记足迹。 |

**编选检查**　把第二篇换成同题的另一篇，如果那句过渡照样成立，说明还没写清这两篇的关系。材料不足时允许只推荐一篇。读者要视频时仍按要求找视频。

### 本地编刊实验 · 换掉第二篇（2026-12-14）

读者问「摄影机转过去时，错过了什么？」首篇说，镜头刚转过去，听的人已经笑过了。第二篇写广角拍下了整个房间。导语可以接一句「换成能收下整间屋子的广角，还会错过那个笑容吗？」换成谈收音的文章，这一问就该撤掉。以上为[合成回放](../server/tests/test_editorial.py)，不作下方电影试刊的主创引文。

| 查过的源码与许可 | 用在回响的哪一步 |
| --- | --- |
| [声渡的跨节目片段](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/src/lib/ai.ts#L788-L821)保留编号、节目名和可选时间，[渲染器](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/src/components/Markdown.tsx#L26-L56)分开处理来源与时间。[AGPL-3.0-only，Tauri 与 React](https://github.com/joeseesun/subcast/blob/062213847f1decbd14e874d0a30c87dbe8a59c53/package.json#L1-L26)。 | 借用逐处核对的思路。导语从首篇的具体细节写起，每句过渡交回前后两篇各自独有的原文短语，程序按篇序逐一核对。影音简介只标检索预览。 |
| [乔木 AI RSS](https://github.com/joeseesun/qiaomu-ai-rss/blob/2070cae22af9992aca40666b32b7e44522e1ed36/src/api.ts#L155-L197)先交可读原文，改写和翻译可以单独失败。[摘录定位](https://github.com/joeseesun/qiaomu-ai-rss/blob/2070cae22af9992aca40666b32b7e44522e1ed36/src/excerpt-anchor.ts#L80-L93)遇到歧义放弃跳转。[GPL-3.0-only，Obsidian 插件](https://github.com/joeseesun/qiaomu-ai-rss/blob/2070cae22af9992aca40666b32b7e44522e1ed36/package.json#L1-L39)。 | 保留已核原段。两篇共有的短语不能单独支撑过渡。导语服务暂不可用时可凭篇名继续读，预算错误照常报告。 |
| 新看了 [Lenny 知识库的检索与回读](https://github.com/joeseesun/lennys-podcast-newsletter/blob/a0e29023ac165f0300cd81d6eb7059dec1385bc6/SKILL.md#L90-L95)。[Python 脚本](https://github.com/joeseesun/lennys-podcast-newsletter/blob/a0e29023ac165f0300cd81d6eb7059dec1385bc6/scripts/lenny_search.py#L87-L151)区分命中片段与按行读取的原文，附截断标志。[脚本为 MIT](https://github.com/joeseesun/lennys-podcast-newsletter/blob/a0e29023ac165f0300cd81d6eb7059dec1385bc6/LICENSE)，[完整档案另有使用限制](https://github.com/joeseesun/lennys-podcast-newsletter/blob/a0e29023ac165f0300cd81d6eb7059dec1385bc6/references/01-start-here/LICENSE.md#L9-L25)。 | 现有原刊核对流程已能提供短摘。只向导语传入读者问题、篇名与已核原句，剔除检索摘要和 AI 推荐语。未引入检索脚本或档案。 |

[本地实现](../server/echoes/editorial.py)只为第一组连续且信息足够的原句调用一次导语模型。短句、影音和链接保留在原位。沿用原有检索、原段入口和书架数据，独立实现，未移植外部代码或增加依赖。原文匹配可以发现错引，无法保证 AI 对材料关系的解释准确。真实试读仍需判断这句话是否让人想翻到下一篇。

### 编刊前，先聊一句还是直接开始？

[D-127](../PRODUCT_CONTEXT.md) 确认两种走法。试读时建议沿用同一个输入框，提供「直接编一期」和「先聊一句」，让读者用自己的话说，不必先给话题分类。具体文案和位置待试。

这次选题中，读者提到《一切如你所见》，再聊一句后说想了解电影制作的背景。于是试刊从讨论观众如何判断真相，转向两位导演如何相识、开拍和剪辑。如果读者一开始就问「《一切如你所见》是怎么拍出来的」，直接按这个问题编刊即可。

下面是另外三组模拟对话，用来检查追问能否改变选材。末列是拟寻找的材料。

| 读者先说 | 尤利西斯问 | 读者补充 | 优先找什么 |
| --- | --- | --- | --- |
| 刚看到一家公司试行每周四天工作制的新闻。 | 你最想听谁聊聊这件事？ | 客服。他们周五还得接电话吧？ | 这家公司的试行安排、客服排班和一线员工访谈 |
| 想读点安史之乱的事。 | 怎么想起这段历史了？ | 重读《春望》，突然想知道那时候长安人怎么给家里捎信。 | 战乱中的家书、民间捎信的记载和唐代交通史研究 |
| 最近对张爱玲有点好奇。 | 她哪一点让你好奇？ | 她给朋友写信，也像小说里那么冷吗？ | 她写给朋友的公开书信和小说片段，让读者自己比较语气 |

**试读检查**　先聊后跳过，原话题应保留，能直接开始编刊。补充了具体兴趣，就比较前后两版的第一份材料，看读者能否从入选理由认出自己补充的那个细节。

### 第一期试刊 · 《一切如你所见》是怎么拍出来的？

*回响 · 电影制作手记。人工编选，2026-12-14。以下保留影片后半段的悬念，外部访谈全文含剧透。*

两位导演找 A24 谈这部纪录片时，先争取到了一件事。如果拍着拍着发现没有电影可拍，他们可以停下来，不交成片。后来，他们带回了大约 700 小时的素材。[《TheWrap》映后报道](https://www.thewrap.com/creative-content/movies/nathan-fielder-needs-help-to-understand-elizabeth-holmes-doc/) · [A24 主创对谈全文](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe)

**01　你还有四成没看完**

2020 年，兰斯·奥本海姆从试映系统里发现，内森·菲尔德看他的第一部长片《Some Kind of Heaven》，进度停在了 60%。他给这位素未谋面的观众写了封邮件，打趣说后面还有 40%。菲尔德当天就回了信。两个人从打长电话聊到深夜泡酒吧，慢慢成了朋友，一直在找能一起拍的东西。[Vulture 对两人的采访，原文搜 `60 percent`](https://www.vulture.com/article/lance-oppenheim-you-can-see-everything-primetime-interview.html)

**02　魔术师请观众随便说个名人**

洛杉矶魔术城堡的近景魔术表演上，有人喊出了伊丽莎白·霍姆斯的名字。奥本海姆刚好听说，霍姆斯一方已经联系过 A24，希望有人拍下她入狱前的生活。关于她的报道、播客、剧集已经这么多了，奥本海姆好奇的是，她为什么偏偏在这时候想让摄影机进门？

菲尔德打给 A24，约到了见面。奥本海姆记得，大约两周后，他们已经到了现场。此时离霍姆斯入狱还有 34 天。[奥本海姆与卡梅伦·克罗的对谈，原文搜 `close-up magic room`](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe) · [A24 影片页](https://a24films.com/films/you-can-see-everything)

**03　第一天，摄影机转向了导演**

菲尔德原本打算待在镜头外。可霍姆斯和伴侣比利·埃文斯一直问他问题，他在画外接话，聊得久了，摄影师自然就把镜头转向了他。麻烦也跟着来了。等摄影机从说话的人转向听话的人，最想看的那几秒反应已经过去了。[《Variety》记录两位导演在纽约电影节的讲述](https://au.variety.com/2026/film/global/elizabeth-holmes-you-can-see-everything-secret-filming-40954)

第一天结束后，他们放弃了单机拍法。两台机位可以同时拍到对话双方，奥本海姆却发现，镜头贴着脸拍，又会漏掉四周的事。于是他亲自操作第三台广角摄影机，留下整个房间的动静。[British GQ 访奥本海姆，原文搜 `micro expressions`](https://www.gq-magazine.co.uk/article/you-can-see-everything-lance-oppenheim-interview-21-11-26)

**04　剪辑室里，先看最谈不拢的片段**

两位导演每天收工后对一遍见闻，常常连一件小事意味着什么都说不到一起。后来和剪辑师亚当·洛克-诺顿一起看素材，他们格外想重看那些分歧最大的时刻。[纽约电影节映后谈报道](https://au.variety.com/2026/film/global/nathan-fielder-elizabeth-holmes-you-can-see-everything-liar-40914/) · [《滚石》主创对谈，含后半段剧透](https://www.rollingstone.co.uk/film/features/you-can-see-everything-interview-nathan-fielder-lance-oppenheim-amanda-seyfried-66511/)

奥本海姆在 [A24 播客](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe)里转述过一段对话。原文搜 `all 700 hours`，以下为回响试译。

> 菲尔德问剪辑师「你觉得我们做出来的这部片子，能代表那整整 700 小时的素材吗？」
>
> 亚当说「我想能吧。」

**接着看和听**　[纽约电影节双导演映后谈](https://www.filmlinc.org/nyff2026/daily/nathan-fielder-and-lance-oppenheim-on-you-can-see-everything-and-documenting-elizabeth-holmes/)有现场录像和音频。想听奥本海姆细谈拍法，可以听 [IndieWire《Filmmaker Toolkit》](https://podcasts.apple.com/ie/podcast/you-can-see-everything-primetime-director-lance-oppenheim/id1142632832?i=1000797123013)前半段，节目目录标注 33:18 起转谈另一部电影。已核页面与文字资料，未逐秒核对影音。

**留给读者的一问**　假如剪辑台上有同一秒的三个画面，霍姆斯的脸、菲尔德的脸、整个房间，你会留下哪一个？

### 读到一半，怎么让人留在这一段

| 项目与可核对细节 | 回响已有的做法与可试改动 |
| --- | --- |
| [乔木 AI RSS](https://github.com/joeseesun/qiaomu-ai-rss)按小标题定位，切阅读版本时更新目录，还能调行距、版心。它把原文、翻译和改写分开。 | [当前阅读器](../web/src/reader.tsx#L297-L342)已有字号、三种语言模式和按段跳转。长访谈可以让目录先显示采访者的问题，点一下回到提问和接话。优先用原刊问句，原文无标题时保留按段跳转。 |
| [乔木阅读](https://reader.qiaomu.ai/)能在选文旁提问，笔记可回到来源。[Sip](https://sip.qiaomu.ai/)让正文与回答同时留在屏幕上。 | [现在](../web/src/reader.tsx#L351-L373)「对谈」会进入对谈页，「追问」会建立新专题。可试着让手机上的「对谈」先在半屏回答一句，原段仍露在上面。读者想查别的材料时才开新专题。 |
| [乔木剪藏](https://clipper.qiaomu.ai/)关闭卡片保留草稿。[保存逻辑](https://github.com/joeseesun/qiaomu-clipper/blob/d4318d9d434fb71e2ac592fb5e002ca511f3bb17/src/utils/learning-composer.ts#L186-L205)分存个人想法、摘录、AI 补充、出处和时间。 | [回响换段时会确认是否放弃手记](../web/src/reader.tsx#L133)。可按原文版本和段落暂存一份草稿，回读前文再回来接着写。只有读者保存才进入书房。 |

**哪些可拿来试**　[乔木剪藏](https://github.com/joeseesun/qiaomu-clipper)标注 MIT，和 [Defuddle Skill](https://github.com/joeseesun/defuddle-skill) 都使用 [Defuddle](https://github.com/kepano/defuddle) 提取网页。可拿同一篇授权访谈与回响对读，逐项看署名、问答、图注和分行是否保留。[乔木 AI RSS](https://github.com/joeseesun/qiaomu-ai-rss/blob/main/LICENSE) 和 [乔木阅读](https://reader.qiaomu.ai/)标注 GPL v3，[声渡](https://subcast.qiaomu.ai/)与 [Sip 客户端](https://github.com/joeseesun/sip)标注 AGPL v3。本轮只参考交互，未引入代码。

### 同一个问题能否读到两位作者各自的回答

以「作家最初的创作冲动从哪里来？」试编。[Jeremy Robinson 访谈](https://en.wikinews.org/wiki/Wikinews_interviews_novelist_Jeremy_Robinson)和 [James Bruno 访谈](https://en.wikinews.org/wiki/Wikinews_interviews_novelist_James_Bruno)各有五组问答。网页把问题放在 `p`，回答放在 `dd`。旧解析漏了回答，反而收进了分享与纠错提示。参考 [Defuddle Skill 的正文与元数据分离方式](https://github.com/joeseesun/defuddle-skill/blob/main/skills/defuddle/SKILL.md)，沿用回响的解析器，保留段序及原刊署名。两篇各自的存档声明均为 CC BY 2.5，优先于站点通用标记。

2026-12-14 以两份原刊 HTML 副本在隔离数据库试编。阅读全文分别得到 15、17 段，包含文首日期。按关键词挑原句时，两篇最先命中的都是采访者的提问。将紧接着的回答作为候选，保留问句作上下文，定位分别落到第 9、11 段。编刊没有产生阅读记录。[回归样例](../server/tests/test_magazine_fulltext.py)覆盖问答、重复内容、缺少全文及同题补查。试编使用固定检索结果和选稿判断，未验证真实模型的选稿质量。运行环境的域名解析未通过抓取器的公网地址检查，未放宽该检查。

### 编排与出版工具

建议先让同一期在手机上读得下去，再考虑导出。像 [Knowledge Site Creator](https://github.com/joeseesun/qiaomu-knowledge-site-creator) 这样从主题自动创作整站文案的工具可参考目录组织，回响的选文仍以核过的材料为准。[Mondo](https://github.com/joeseesun/qiaomu-mondo-poster-design) 可借鉴从题材挑选封面意象的做法，沿用回响的版画风格。配图展示遵循[产品原则](../PRODUCT_CONTEXT.md)。

| 项目与许可依据 | 现成能力 | 回响可以怎样试 |
| --- | --- | --- |
| [Qiaomu Publish](https://github.com/joeseesun/qiaomu-publish/blob/main/README.md#L57-L76) · [MIT](https://github.com/joeseesun/qiaomu-publish/blob/main/LICENSE) | Obsidian 笔记可预览、导出 HTML 或长图，[按篇另存排版](https://github.com/joeseesun/qiaomu-publish/blob/main/src/main.ts#L98-L108)。 | 优先借这个做法。访谈突出问答，影评突出引文。换版式、切双语后检查摘录能否回到同一段。 |
| [Info Card Designer](https://github.com/joeseesun/qiaomu-info-card-designer/blob/main/SKILL.md#L48-L90) · [MIT](https://github.com/joeseesun/qiaomu-info-card-designer/blob/main/LICENSE) | 从文字或链接提炼要点，排成 HTML 卡片再截图。 | 只借标题和导语的层次。目录留一个值得点开的问题，正文保留可选文字。 |
| [Joka](https://github.com/joeseesun/joka/blob/main/README.md#L18-L28) · [MIT](https://github.com/joeseesun/joka/blob/main/LICENSE) | 桌面端收集多段摘录，去重后导出组图。 | 可独立试排卷末摘录页。站内保留作者、刊名和返回原段的入口，私人手记默认不入图。 |
| [Cover Fonts](https://github.com/joeseesun/qiaomu-cover-fonts/blob/main/README.md#L22) · [思源宋体 Heavy 授权](https://github.com/joeseesun/qiaomu-cover-fonts/blob/main/licenses/notoserif-heavy.txt) | 提供编辑风格的中英配字，标题用的思源宋体 Heavy 有 OFL 1.1 字体子集。 | 可单独试用这一款刊头字，保留授权声明，手机上检查人名缺字和加载时间。 |
| [EPUB Book Generator](https://github.com/joeseesun/qiaomu-epub-book-generator/blob/main/scripts/gen_epub_enhanced.py#L678-L855) · [README 标注 MIT](https://github.com/joeseesun/qiaomu-epub-book-generator/blob/main/README.md#L360-L362) | 按文件名排序读取 Markdown，嵌图并生成带目录的 EPUB。[仓库根目录](https://github.com/joeseesun/qiaomu-epub-book-generator)未见独立许可文件。 | 离线合刊后置。试排可用文件名前缀固定篇序，仅打包获准收录的图文，受限材料留导语和原刊链接。 |

**一次手机试读，待做。** 请想了解这部片制作背景的读者试读。用同一批材料，分别展示现有来源卡与按制作过程编排的试刊。观察读者是否主动打开主创原话，能否讲出一次拍摄选择的来由。隔天只提示「700 小时」，看能否找回剪辑师的回答和当时的手记。

**另记一项阅读器实验。** 本地用自拟的两行英文 `The bus turns left\nbeside the river` 测试。[Markdown 分段](../server/echoes/source.py#L21-L38)把单换行合成空格，[专题短摘筛选](../server/echoes/editorial.py#L200-L226)得到 0 条，加句号后得到 1 条，分行已消失。HTML 中特定的[诗行标记另有测试](../server/tests/test_reading.py#L36-L43)，不能推断所有原文都会丢分行。选诗时要单独核对原排，无法保留时直接去原刊读，不给原诗补标点。

## 10. 文艺人格初访，能不能从两张卡开始（2026-12-14）

**为什么做这两题？** 回响需要知道读者想走进怎样的作品，以及在里面关心什么。手机首屏点明「文艺 MBTI」，每题只给两张图文卡。正式版沿用 A 版双卡设计，所有新用户保存后立即看到初始画像。能否从自己的选择看懂结果，比记得一个有趣的外号更重要。

[早期视觉样张（保留原题）](../prototype/literary-intro/index.html) · [封面、照片与出处](../prototype/literary-intro/SOURCES.md) · [前版插画与提示词](../prototype/literary-intro/PROMPTS.md) · [浏览器检查](../prototype/literary-intro/check.cjs)

### 从旧入口到新版初访

旧版本先选「多聊两句」或「挑几个答案」。第二屏可以输入作品名、从豆瓣选、挑兴趣和领域，也能点「随便看看」绕过标签。[入口与取卡逻辑](../server/echoes/survey-entry.js)已经允许跳过标签，[后续追问](../server/echoes/survey-questions.js)也已区分人物、形式、声音等细节。还没想好聊什么的人，要先判断该用哪个入口。这个判断是否真的让人退出，目前没有行为数据。

[正式入口](../server/echoes/survey-setup.js)直接挑卡，不要求读者自填或点选标签。首题下方和两题后的确认页保留豆瓣 ID 选填。只有点击「读取公开标记」才会访问豆瓣，保存所选的一部作品和状态。初始画像不依赖模型。豆瓣或模型暂不可用时，读者同样能完成初访。

### 同样是做选择，产品想换来什么

以下资料查阅于 2026-12-14。区分品牌活动、初次设置和持续推荐。没有登录竞品账号实测，也没有取得它们的留存或转化数据。

| 场景与材料 | 可以核对的做法 | 给回响的取舍 |
| --- | --- | --- |
| SBTI，2026 年 4 月。[北京日报当日体验](https://xinwen.bjd.com.cn/content/s69d86ab4e4b0687a2893cde7.html) · [经济参考报核对出处](https://www.jjckb.cn/20260410/0e60fe3425434be8a5d2511976b4b0c9/c.html) | 记者体验了 31 题，结果有主类型、短解读和维度分数。「无所谓人」这样的名字能直接拿来开玩笑。当时已有多个网页版本，原视频后来删除。 | 借一个能说给朋友听的绰号，让笑点落在具体行为上。没有可靠证据说明原版用了哪种翻页动效，也没有理由照搬题量和评分。 |
| 网易云音乐《主导色》，2021 年营销 H5。[品牌提交的案例](https://www.digitaling.com/projects/164275.html) · [逐题复盘](https://www.h5anli.com/cases/202105/wangyimusic.html) | 八道视听题，前七题三选一，结尾二选一。听同一声开门，有人想到危险，有人想到酒吧来了生客，有人想到等的人终于回家。每幕有细节动效。 | 先创造一个人人都能进入的瞬间。没看过作品的人也能凭题目和照片选。题型统一用二选一。 |
| 汽水音乐，2022 年内测。[爱范儿体验](https://www.ifanr.com/app/1483431) · [1.2.0 逐屏分析](https://www.woshipm.com/evaluating/5397878.html) | 初次注册先选风格，再选语言。后一屏是等大图卡，可跳过，按钮文案提示这是末步。 | 保留等大、可跳过、知道快结束的感觉。把风格分类交给编辑，读者直接看到可选的内容。 |
| [豆瓣指南](https://help.douban.com/doc) · [Spotify 个性化负责人访谈，2021](https://newsroom.spotify.com/2021-10-13/adding-that-extra-you-to-your-discovery-oskar-stal-spotify-vice-president-of-personalization-explains-how-it-works/) | 豆瓣先让人找到具体书影音，收藏时可加标签。Spotify 描述了从新用户选出的熟悉艺人引出新创作者的做法。 | 作品和创作者都可以单独成卡。认识名字的人能会心一笑，陌生的人也能靠情境决定。 |
| [My Art Taste 题型与算法说明](https://myarttaste.com/guides/how-the-taste-quiz-works/) | 短版五轮、长版十二轮，每轮并列两幅画，整张可点。长版允许回退和中立，结果附六幅画组成的画墙。 | 这是最接近的二选一参照。回响也可以让已选的图重现在结尾。暂不把画风和配色转成固定人格分数。 |
| [Netflix 推荐说明](https://help.netflix.com/zh-cn/node/100639) · [网易云设计师复盘](https://www.uisdc.com/163-music-personalized-recommendation) | Netflix 可选几部喜欢的作品，也可跳过，后续观看会取代初选。网易云调整推荐理由的位置后，有老用户以为个性推荐消失了。 | 初选只决定第一句从哪里谈起。题词里让人认出刚选的两个细节，后续以读者亲口说的为先。 |

**为什么保留「换一组」。** [Loepp 等，CHI 2014，第 7–9 页](https://interactivesystems.info/system/pdfs/297/original/chi-14-choice-based-preference-elicitation-for-collaborative-filtering-recommender-systems.pdf?1560346076=#page=7)让 35 人比较几种电影推荐界面。[作者论文第四章](https://duepublico2.uni-due.de/servlets/MCRFileNodeServlet/duepublico_derivate_00074056/Diss_Loepp.pdf#page=82)也记录了实验设计与局限。实验让人连续五轮在两组电影之间作选择，也能表示没有偏好。没有明确目标时，参与者更愿意用这种方式。这项研究没有测实际回访，也没有比较单张电影卡的二选一和三选一。两张都不喜欢、两张都喜欢、都不熟，读者都需要一个不勉强自己的出口。

### 两次选择怎样指向文艺人格

第一题确定语境，每张卡在名称旁写一句邀请，例如《重庆森林》的「在霓虹下擦肩而过」。第二题让读者在这个语境里选择更在意的东西，卡面同时给出物件和关注点。即使没有看过作品，也能凭这一句话选择。

| 第一题的场景 | 第二题的物件与关注点 | 初始画像 | 可以从哪里开始 |
| --- | --- | --- | --- |
| 《重庆森林》 | 那盘磁带 · 听一首歌里的心事 | 余韵收藏家 | 让配乐替人说话的电影 |
| 《重庆森林》 | 凤梨罐头 · 追问过期那天的结局 | 故事追踪者 | 日常小物里的倒计时 |
| 王家卫 | 旧磁带 · 听声音怎样剪接时间 | 形式玩家 | 声音先于画面响起的剪辑 |

[正式题库](../server/echoes/first-pairs.json)现有 12 组入口、24 个情境、48 条基础路径，覆盖既有九种文艺角色。两题就能得到第一次审美印象。对应关系出自编辑设计，尚未通过读者访谈验证，也不换算心理测验的四字母类型。

### 怎样让下一题更贴近这个人

- **还没有线索时留足选择。** 每次进入未完成的初访，先打乱 12 组顺序。换组会走完一轮再重复，上一题保留原组。随机顺序只提供变化，换组不扣分。
- **只用读者带来的那一条。** 有了自选豆瓣标记，读者可以让 AI 从 12 组里挑开场，或点「直接开始」。[本地选题](../server/echoes/survey-pair.js)先匹配作品名，再查编辑整理的关联片目和书目，最后参考读、看、听的类型。例如《盗梦空间》可以带出《星际穿越》，《变形记》可以带出卡夫卡。确认页才添加标记时，保留已经答过的内容，后续加映参考这条标记。
- **用加映看看另一面。** 选完《重庆森林》里的「听一首歌里的心事」，可以请 AI 挑一幕。例如换到《星月夜》，再选「读星光里的孤独」或「看冷暖色怎样交锋」。前者呼应余韵收藏家，后者补充形式玩家。可以换一幕、返回原选择、改选或移除。出题时给出的《星月夜》本身不能算读者的偏好。
- **组合数的口径。** 每条基础路径可以加映其他包含相同关注角度的场景，每场两种选择。将 48 条路径下各自可选的加映答案相加，共 432 种三题组合。数值由[遍历测试](../server/tests/test_onboarding.py)核对，不代表画像数量或测评准确率。

**2026-12-15 · AI 只负责在候选中选题。** [选题服务](../server/echoes/onboarding.py)先用题库还原已经点选的内容。加映候选必须与第一题情境不同，且其中一个选项与第二题关注角度相同。模型比较不同场景能否帮助区分相邻兴趣，只返回编号。客户端和服务端都检查候选范围。模型无法修改文案、画面、得分或已选答案。

[初访页面](../server/echoes/survey-setup.js)只在读者点 AI 入口后请求，换组、换幕和普通保存都不请求。等待时可点「直接看题」。3 秒超时、服务不可用或返回越界时按本地规则展示，旧响应不会调换眼前的卡片。仅对采用了模型返回的有效候选显示 AI 标识。同一次初访中，相同输入复用第一次挑题结果。实际的相关度、等待体验和对画像的帮助仍需真人试用验证。

新电影的情境参考 [Paramount《星际穿越》](https://www.paramountpictures.com/movies/interstellar)、[戛纳《千禧曼波》](https://www.festival-cannes.com/en/f/millennium-mambo/)、[戛纳《帕特森》](https://www.festival-cannes.com/en/f/paterson/)和 [Criterion《花样年华》](https://www.criterion.com/films/198-in-the-mood-for-love)。新设问、物件和题词都是为互动创作的想象。

[Criterion 影片资料](https://www.criterion.com/films/226)可核对《重庆森林》的快餐店、音乐与凤梨罐头。卡上的设问与题词是创作。**「单曲循环的共犯」只作题词。** 记录所选场景和关注点，将回响推测的角色、选材方向单独保存。未选罐头不代表讨厌悬疑，选了磁带也不代表看过电影。直接领卡沿用初始角色，补充交流后优先考虑读者的新回答。

### 怎样兼顾人文气质和好玩

- **卡面像一本选得好的刊物。** 作品、人物、事件、梗都能独立成卡。题材可以从汪曾祺跨到情景喜剧。同组共用一个邀请，双方都值得选。避免让一边代表高雅、另一边负责搞笑。
- **像一本随手画的观影手记。** 参考 [Excalidraw](https://github.com/excalidraw/excalidraw) 的手绘风格和 [Rough.js 的斜排线示例](https://roughjs.com/)。在不透明的彩纸底上用略微错开的两笔勾边，排线越靠近片名越淡。《重庆森林》配浅青色的香港楼群，《武林外传》配杏橙色的客栈飞檐。选中哪一部，下一题的缩图就用哪一种颜色包边。颜色和手绘图案只帮助辨认选择，不参与角色判断。测试时按 [W3C 的对比度计算方法](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)检查卡名和底色，目标至少 4.5∶1。
- **笑点留到第二拍。** 选项先让人看见具体的东西，题词才抖包袱。可储备两组未制图的题。事件题「只能拿一张后台证，去伍德斯托克的调音台，还是戛纳电影节的字幕间？」梗题「片尾灯亮了，群聊先弹出哪句？」配「真香」和「这集我看过」，各配一张场景照。梗过时就换，不懂梗不影响下一题。
- **动效跟着手走。** 票根版和手机放映厅版的影视速写从左向右展开，海报保持完整。点选时卡片抬起，片名下的手绘线伸长。题词页把两张图叠放在一起，保留各自的色边。系统开启减少动态效果时直接呈现下一状态，选择依据仍然可见。[W3C 减少动态效果示例](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)
- **每张图都可能改变答案。** [Netflix 美术图实验](https://netflixtechblog.com/artwork-personalization-c589f074ad76)展示了同一部影片可以用不同画面突出不同看点。试读时交换左右或上下位置，再换照片复测。若读者只想要画中那只猫，就该承认得到的是对这幅画的兴趣。

### 试读方法与边界

双击样张，底部箭头或键盘左右键切换 A 票根、B 放映厅、C 对页，当前答案保留。A 便于对照文字和图，B 让人先看画，C 在手机上把两张封面并排，每张封面下方直接接片名色条，点图或片名都能选。桌面 C 版左侧预览，右侧点选。首题可换四组，次题跟随刚选的内容，支持回退、跳过和重试。共 16 条预写结尾。刷新清空答案。不连接账号、豆瓣、模型或正式发卡。公开分享仍按现行规则只展示文艺卡正面，试读里的两张选择图只供本人看。

下一轮让熟悉和没看过这些作品的人各试一遍手机。先不讲玩法，看他们会不会直接点卡。再问「刚才是片名还是封面让你想点？」和「哪句话像你，哪句纯属猫在瞎猜？」最后请他们任选一句愿意接着谈的题词。若反复换组才敢选，换掉需要背景知识才能看懂的题目或配图。若只记住绰号，想不起为什么得到它，先重写题词与追问。实际完成率、长期推荐效果、iPhone 真机和真实读者反馈均待验证。
