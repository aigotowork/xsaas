# 表格结构菜单

在当前表格前后增删行列，或删除整张表格。

根据选区是否在表格内及命令能力派生菜单状态。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 菜单组件、hook 与可见性辅助导出 |
| [table-dropdown-menu.tsx](table-dropdown-menu.tsx) | 表格结构动作与命令执行 |
| [use-table-dropdown-menu.ts](use-table-dropdown-menu.ts) | 表格内状态、各动作可用性和菜单可见性 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
