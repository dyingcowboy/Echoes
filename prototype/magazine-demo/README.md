# 回响 · 文化杂志

## 作家访谈 02《动笔之前》

**本期问题**　作家最初的创作冲动，从哪里来？

点作家姓名，从头读完整访谈。点「从这个问题读起」进入罗宾逊的回答，答完可以直接跳到布鲁诺面对同一个问题的回答。长访谈单语连续阅读，双语在桌面左右对照，手机逐段对照。直达两份回答的地址分别为 `#01-answer` 和 `#02-answer`。

- [维基新闻专访杰里米·罗宾逊](https://en.wikinews.org/wiki/Wikinews_interviews_novelist_Jeremy_Robinson)，2008 年 3 月 13 日，15 段。
- [维基新闻专访詹姆斯·布鲁诺](https://en.wikinews.org/wiki/Wikinews_interviews_novelist_James_Bruno)，2008 年 2 月 23 日，17 段。

原文署名 Contributors to Wikimedia projects。二文各含五组问答，保留原刊日期、导言与问答顺序。依照原刊各自存档声明，访谈原文及中文译文采用 [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/)。整理说话人标记及排版，去掉网页导航和外部链接列表，中文翻译与卷首文字由 AI 编写。封面和扉页选用文森特·梵高的[《成堆的法国小说》](https://commons.wikimedia.org/wiki/File:Vincent_van_Gogh_-_Piles_of_French_novels_-_Google_Art_Project.jpg)，梵高博物馆藏，Google Art Project / Wikimedia Commons，公共领域。

本期用固定检索结果及选稿判断，原刊 HTML 副本经本地取文、入库、阅读接口回读后与译文逐段配对，保存在 [novelists/issue.json](novelists/issue.json)。导出不需要数据库、模型或联网。执行以下命令，在指定目录打开 `Echoes-02.html`。测试逐段核对双语文本、同题跳转、目录与署名链接。

```sh
DEMO_OUT="${TMPDIR:-/tmp}/Echoes-magazine-preview" NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs --export --interviews
```

## 电影手记 01《第三台摄影机》

**本期问题**　拍一场谈话，从约访到剪辑，导演怎样决定我们能看见什么？

双击 [index.html](index.html) 或打开导出的单文件版。封面随鼠标轻转。点封面翻开目录，点任一标题直接进入全文。左右键、翻页箭头或横滑可以换篇。「目录」回到本期篇目，「合上」或 Esc 回到封面。开启减少动态效果时跳过翻页动画。

默认双语对照，桌面左右分栏、手机逐段排列。可随时切换原文、双语对照或译文，尽量保留当前段落的位置。当前读法在换篇时保留，刷新后恢复双语。

目录页可听导读，点句子跳播，关闭即停。出版信息交代双语手记、引语与导读来源，另附访谈短摘与取景实验。地址支持 `#index` 和 `#01` 至 `#03`。仅做本地阅读演示，无账号、模型请求、书房写入或阅读统计。只有主动点来源链接才需联网，部分原刊可能需订阅。

### 本期依据

这期演示使用[回响三篇双语手记](../roam-reading/stories.js)的本地样文，每篇六段。目录从同一个问题出发，先看开拍前的约定，再看说话人和听话人怎样同时入镜，最后看同一秒的几个画面怎样取舍。三篇均可在站内读完。外刊访谈和报道仅用于引文与资料核对，本演示未抓取或转载这些外刊全文。

- [British GQ，Zack Hauptman 采访兰斯·奥本海姆](https://www.gq-magazine.co.uk/article/you-can-see-everything-lance-oppenheim-interview-21-11-26) 与 [Variety 的纽约电影节报道](https://au.variety.com/2026/film/global/elizabeth-holmes-you-can-see-everything-secret-filming-40954)记录拍摄方式的变化。
- [Rolling Stone UK 的主创对谈](https://www.rollingstone.co.uk/film/features/you-can-see-everything-interview-nathan-fielder-lance-oppenheim-amanda-seyfried-66511/)谈到剪辑时的分歧，以及菲尔德转述的问答。[A24 播客文字版](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe)提供奥本海姆的转述。两处问法有别，不能当成剪辑师本人的两份逐字访谈。
- 手记和引语中译由 AI 预先编写。封面及 50 秒中文导读复用[已有试刊素材](../roam-reading/README.md)。遵循[配图展示原则](../../PRODUCT_CONTEXT.md)，保留原刊图片署名，读者界面不提示配图生成方式。

### 复核

在当前工作树根目录用已有 Web 依赖执行。第二条命令会另存离线版和浏览器预览。

```sh
NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs
DEMO_OUT="${TMPDIR:-/tmp}/Echoes-magazine-preview" NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs --export
```

检查 1360、768、390 和 320 像素宽度的封面开合、卷首问题、三篇之间的联系、目录选篇、全文的三种模式、段落位置、来源链接、逐句跳播、无障碍动效偏好和横向溢出。桌面浏览器的窄屏模拟无法替代 iPhone Safari 真机试读。
