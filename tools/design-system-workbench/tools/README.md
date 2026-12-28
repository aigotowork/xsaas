# 工作台构建与验证工具

由根 `build:design-system-workbench` 和 `test:design-system-workbench` 调用，构建独立离线 HTML 并验证真实浏览器交互。

| 路径 | 职责 |
| --- | --- |
| [build.mjs](build.mjs) | 生成静态编辑器 fixture、暂存 Vite 构建并内嵌脚本/样式/许可后替换 HTML |
| [release-paths.mjs](release-paths.mjs) | 构建与验证共享的根 `dist` 交付路径 |
| [component-sources.mjs](component-sources.mjs) | 独立生产组件来源发现；组件和编辑器的聚合/专项验证共用辅助文件角色分类，区分测试、Storybook 和 preview fixture |
| [verify-browser.mjs](verify-browser.mjs) | detached file 或指定开发 URL 的浏览器宿主、检查编排与证据输出 |
| [browser/](browser/README.md) | 主题、模块、视觉几何和可访问性检查 |

失败恢复与输出隔离边界见[工作台入口](../README.md)。工具消费 [prototype](../prototype/README.md) 和局部专项 fixture；检查结果归验证记录，不写入生产源码。
