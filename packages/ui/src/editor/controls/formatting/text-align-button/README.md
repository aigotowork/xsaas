# 文本对齐按钮

设置当前文本块的左、中、右或两端对齐。

宿主需注册 textAlign 扩展；控件区分当前激活值与命令可用性。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与对齐辅助导出 |
| [text-align-button.tsx](text-align-button.tsx) | 按钮、Tooltip 和快捷键徽标 |
| [use-text-align.ts](use-text-align.ts) | 对齐类型、图标、快捷键与状态/命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
