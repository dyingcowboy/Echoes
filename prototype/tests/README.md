# 原型交互回归

这些脚本只用于设计阶段的本地演示。当前验证环境为 Node.js v26.13.1 和 jsdom 24.1.3。依赖已可用时，从解压后的项目根目录运行以下命令。

```sh
for suite in prototype/tests/*.cjs; do node "$suite" || exit 1; done
```

单独验证段落回查可运行 `node prototype/tests/recall.cjs`。脚本用内存中的浏览器状态模拟关闭与重开，滚动只检查定位目标。research.cjs 会等待模拟计时器。真实滚动位置、视觉布局、iPhone Safari、跨设备同步、模型与网络响应都需要另行验证。

1.0 新增 review.cjs。覆盖状态入口、独立样例、移除、追问、意见存储和内嵌 PRD。弹窗使用模拟方法。编辑 docs/PRD.md、prototype/review.css 或 prototype/review.js 后，在项目根目录运行 node prototype/sync-review.cjs 更新单文件原型，再执行上述回归。
