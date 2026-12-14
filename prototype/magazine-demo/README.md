# 回响 · 电影手记 01《第三台摄影机》

**试读问题**　读者能否从一期杂志里选中感兴趣的作品，直接读完，再顺手翻到下一篇？

双击 [index.html](index.html) 或打开导出的单文件版。封面随鼠标轻转。点封面翻开目录，点任一标题直接进入全文。左右键、翻页箭头或横滑可以换篇。「目录」回到本期篇目，「合上」或 Esc 回到封面。开启减少动态效果时跳过翻页动画。

默认双语对照，桌面左右分栏、手机逐段排列。可随时切换原文、双语对照或译文，尽量保留当前段落的位置。三篇手记使用回响双语稿的英文和中文版本，三首诗使用英文原作和中文译文。当前读法在换篇时保留，刷新后恢复双语。

目录页可听导读，点句子跳播，关闭即停。出版信息列出作者、版本、译文和导读来源，另附访谈短摘与取景实验。地址支持 `#index` 和 `#01` 至 `#06`。仅做本地阅读演示，无账号、模型请求、书房写入或阅读统计。只有主动点来源链接才需联网，部分原刊可能需订阅。

## 本期依据

- 「拍一场谈话」依次收录[回响三篇双语手记](../roam-reading/stories.js)全文，每篇六段。访谈只作引文与参考资料，不能将这些手记当作外刊全文。
- 「纸上的镜头」收录庞德[《在地铁站》](https://poets.org/poem/station-metro)、桑德堡[《雾》](https://poets.org/poem/fog)和威廉斯[《红色手推车》](https://en.wikisource.org/wiki/Page:Spring_and_all_-_William_Carlos_Williams.djvu/80)。三首诗分别从特写、远景和剪辑回应电影的取景问题。

- [British GQ，Zack Hauptman 采访兰斯·奥本海姆](https://www.gq-magazine.co.uk/article/you-can-see-everything-lance-oppenheim-interview-21-11-26) 与 [Variety 的纽约电影节报道](https://au.variety.com/2026/film/global/elizabeth-holmes-you-can-see-everything-secret-filming-40954)记录拍摄方式的变化。
- [Rolling Stone UK 的主创对谈](https://www.rollingstone.co.uk/film/features/you-can-see-everything-interview-nathan-fielder-lance-oppenheim-amanda-seyfried-66511/)谈到剪辑时的分歧，以及菲尔德转述的问答。[A24 播客文字版](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe)提供奥本海姆的转述。两处问法有别，不能当成剪辑师本人的两份逐字访谈。
- 手记、诗歌中译和引语中译由 AI 预先编写。封面及 50 秒中文导读复用[已有试刊素材](../roam-reading/README.md)。遵循[配图展示原则](../../PRODUCT_CONTEXT.md)，保留原刊图片署名，读者界面不提示配图生成方式。

## 复核

在当前工作树根目录用已有 Web 依赖执行。第二条命令会另存离线版和浏览器预览。

```sh
NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs
DEMO_OUT="${TMPDIR:-/tmp}/Echoes-magazine-preview" NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs --export
```

检查 1360、768、390 和 320 像素宽度的封面开合、目录选篇、六篇全文的三种模式、段落位置、来源链接、逐句跳播、无障碍动效偏好和横向溢出。桌面浏览器的窄屏模拟无法替代 iPhone Safari 真机试读。
