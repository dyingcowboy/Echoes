# 回响 · 电影手记 01《第三台摄影机》

**试读问题**　同一批访谈，经过编排之后，读者多看见了什么？

双击 [index.html](index.html) 或打开导出的单文件版。默认从封面开始。页面底部的箭头和键盘左右键都能换读法。仅做本地演示，无账号、模型请求、书房写入或阅读统计。只有点原刊链接才需联网。原刊可能需要订阅，浏览器不支持文字定位时，可用英文短摘在原页搜索。部分访谈涉及剧情。

| 版本 | 可以做什么 | 怎样判断值不值得 |
| --- | --- | --- |
| A 连起来读 | 点封面、篇目或「翻开第一篇」。前两篇末尾可关闭「篇间导语」，点击下一篇继续。第三篇把两处转述放在一起读。 | 不看篇间导语，下一篇仍然吸引人吗？能解释两处不同回答为何可能相容吗？ |
| B 只读原话 | 对读同样五处英文短摘和中文试译，直接去原刊，或回到对应文章。 | 如果只想知道导演怎么回答，哪条路更快？ |
| C 换个机位 | 点摄影机、黑猫、全景，对比同一封面在不同取景下漏掉了什么，再读第一篇。 | 这个例子有没有使广角镜头的用处变得更直观？ |

目录可以直接跳篇。听导读时可点句子跳播，关闭窗口会停播。音频不可用时保留文字。试读开关只在当前页面内有效。地址支持 `?variant=A`、`?variant=B`、`?variant=C` 和 A 版的 `#01` 至 `#03`。

## 本期依据

- [British GQ，Zack Hauptman 采访兰斯·奥本海姆](https://www.gq-magazine.co.uk/article/you-can-see-everything-lance-oppenheim-interview-21-11-26) 与 [Variety 的纽约电影节报道](https://au.variety.com/2026/film/global/elizabeth-holmes-you-can-see-everything-secret-filming-40954)记录拍摄方式的变化。
- [Rolling Stone UK 的主创对谈](https://www.rollingstone.co.uk/film/features/you-can-see-everything-interview-nathan-fielder-lance-oppenheim-amanda-seyfried-66511/)谈到剪辑时的分歧，以及菲尔德转述的问答。[A24 播客文字版](https://a24films.com/notes/2026/11/just-open-your-eyes-with-lance-oppenheim-cameron-crowe)提供奥本海姆的转述。两处问法有别，不能当成剪辑师本人的两份逐字访谈。
- 2026-12-14 核对以上网页。英文为短摘。中文导读、篇间导语、设问与试译均由 AI 预先编写。封面为 AI 生成，取景演示为同一张画的局部。50 秒中文音频为 AI 合成。复用[已有试刊素材](../roam-reading/README.md)，没有新生成的图片或模拟原声。

这期先试验“把两份材料放在一起产生新发现”。是否需要每篇都写过渡，留待读者试读。第三篇的双来源对照是本次单独编排的样例，未接入自动编选，也未改正式产品。

## 复核

在当前工作树根目录用已有 Web 依赖执行。第二条命令会另存离线版和浏览器预览。

```sh
NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs
DEMO_OUT="${TMPDIR:-/tmp}/Echoes-magazine-preview" NODE_PATH=web/node_modules node prototype/magazine-demo/check.cjs --export
```

检查 1360、768、390 和 320 像素宽度的三种读法、图片解码、两处导语切换、原刊链接、逐句跳播与关闭、插画标注和横向溢出。桌面浏览器的窄屏模拟无法替代 iPhone Safari 真机试读。
