# 代码块操作

切换代码块，并为当前代码块选择语法语言。

命令处理复用块选区辅助；语言选择器维护当前菜单选项与别名。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、语言选择器与命令辅助导出 |
| [code-block-button.tsx](code-block-button.tsx) | 代码块按钮与快捷键徽标 |
| [code-block-language-selector.tsx](code-block-language-selector.tsx) | 读取和更新代码块 language 属性 |
| [use-code-block.ts](use-code-block.ts) | 转换检查、块选区处理和切换命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
