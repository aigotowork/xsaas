# 行内标记按钮

切换粗体、斜体、下划线、删除线、代码及上下标。

根据当前 schema 的 mark 与选区派生可用性，复用语义图标与命令错误通道。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 组件、hook、标记定义与命令导出 |
| [mark-button.tsx](mark-button.tsx) | 标记按钮与快捷键徽标 |
| [use-mark.ts](use-mark.ts) | mark 映射、快捷键、状态与切换命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
