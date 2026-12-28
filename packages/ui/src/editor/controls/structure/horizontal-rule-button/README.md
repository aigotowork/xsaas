# 分隔线按钮

在选区插入水平分隔节点。

要求宿主注册 horizontalRule；实际 DOM 与样式归 nodes/horizontal-rule-node。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与插入命令导出 |
| [horizontal-rule-button.tsx](horizontal-rule-button.tsx) | 按钮与快捷键徽标 |
| [use-horizontal-rule.ts](use-horizontal-rule.ts) | schema 检查、可见性和 setHorizontalRule 命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
