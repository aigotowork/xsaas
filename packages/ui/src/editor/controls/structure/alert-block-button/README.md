# 提示块操作

插入 alertBlock，并为当前提示块选择语义变体。

复用 alert-block 节点契约与选中节点状态，变体选择器更新节点属性。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 插入按钮、变体选择器和命令导出 |
| [alert-block-button.tsx](alert-block-button.tsx) | 插入按钮 |
| [alert-block-variant-selector.tsx](alert-block-variant-selector.tsx) | 当前选中提示块的变体选择 |
| [use-alert-block.ts](use-alert-block.ts) | 插入前检查与默认属性命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
