# 工作台浏览器检查

由上层 `verify-browser.mjs` 注入 Playwright page 和结果容器，在离线交付与开发入口上复用检查步骤。

| 文件 | 职责 |
| --- | --- |
| [themes.mjs](themes.mjs) | 风格/模式、token 编辑、portal 与草稿往返 |
| [modules.mjs](modules.mjs) | 模块导航、真实组件操作、编辑器与资产覆盖 |
| [visuals.mjs](visuals.mjs) | token 实际样式、单位、布局几何和窄屏检查器 |
| [accessibility.mjs](accessibility.mjs) | canonical 默认主题下的 axe 检查 |

浏览器、临时副本和结果生命周期由[聚合工具](../README.md)管理。默认主题通过不代表任意用户配色均无障碍；能力范围见[工作台入口](../../README.md)。
