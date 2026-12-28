# 高亮按钮

应用或移除文字高亮，也支持已注册 NodeBackground 的块背景模式。

由颜色浮层复用，工作台也直接展示单色按钮。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与颜色定义的导出入口 |
| [color-highlight-button.tsx](color-highlight-button.tsx) | 按钮呈现、提示与快捷键徽标 |
| [use-color-highlight.ts](use-color-highlight.ts) | 颜色选项、mark/node 模式、状态与命令 |
| [color-highlight-button.scss](color-highlight-button.scss) | 调色板按钮边框与颜色状态 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
