# 表格插入按钮

通过 TipTap table 命令插入指定行列的表格。

要求宿主注册表格扩展；宿主传入行列配置，hook 暴露命令和可用性。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与表格插入辅助导出 |
| [table-button.tsx](table-button.tsx) | 接受行列配置的插入按钮与快捷键徽标 |
| [use-table.ts](use-table.ts) | 表格扩展检查、快捷键和插入命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
