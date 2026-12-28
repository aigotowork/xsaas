# 链接编辑浮层

为当前选区编辑、应用、打开或移除链接。

依赖 TipTap Link 能力，使用编辑工具中的 URI 检查与安全化辅助。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 组件及链接状态/操作 hook 的导出 |
| [link-popover.tsx](link-popover.tsx) | 链接输入与操作浮层 |
| [use-link-popover.ts](use-link-popover.ts) | 链接状态、URL 处理与编辑命令 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
