# 标题级别菜单

从宿主配置的级别中选择标题，或把激活标题恢复为段落。

复用 heading-button/use-heading 的转换判断和命令。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 菜单、状态 hook 与激活级别查询导出 |
| [heading-dropdown-menu.tsx](heading-dropdown-menu.tsx) | 标题级别下拉呈现 |
| [use-heading-dropdown-menu.ts](use-heading-dropdown-menu.ts) | 可用级别、激活级别与菜单动作 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
