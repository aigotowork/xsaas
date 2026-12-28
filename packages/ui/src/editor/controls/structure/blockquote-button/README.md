# 引用块按钮

将当前选区切换为引用块或恢复普通块。

命令使用共享块选区归一化，要求 schema 中存在 blockquote。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与切换辅助导出 |
| [blockquote-button.tsx](blockquote-button.tsx) | 引用按钮与快捷键徽标 |
| [use-blockquote.ts](use-blockquote.ts) | 转换检查、选区处理与切换命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
