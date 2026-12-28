# 标题命令辅助

判断标题可转换性、当前级别与可见性，并执行标题切换。

由同级 [标题下拉菜单](../heading-dropdown-menu/README.md) 复用；当前目录只提供辅助实现。

| 路径 | 职责 |
| --- | --- |
| [use-heading.ts](use-heading.ts) | Level、图标映射、可用性和归一化选区转换 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
