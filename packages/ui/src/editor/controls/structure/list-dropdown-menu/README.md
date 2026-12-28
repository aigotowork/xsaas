# 列表类型菜单

根据选区状态选择无序、有序或任务列表。

复用 list-button/use-list 的类型、可用性与切换命令。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | ListDropdownMenu 组件导出 |
| [list-dropdown-menu.tsx](list-dropdown-menu.tsx) | 列表类型下拉呈现 |
| [use-list-dropdown-menu.ts](use-list-dropdown-menu.ts) | 选项、可见性、激活类型与选择回调 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
