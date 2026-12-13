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
