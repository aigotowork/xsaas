# 列表命令辅助

判断并切换无序、有序和任务列表。

由同级 [列表下拉菜单](../list-dropdown-menu/README.md) 复用；任务列表需要 taskList/taskItem，当前目录只提供辅助实现。

| 路径 | 职责 |
| --- | --- |
| [use-list.ts](use-list.ts) | 列表类型与图标、状态、块选区归一化和切换命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
