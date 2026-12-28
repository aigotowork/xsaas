# 平台用量操作详情

从操作搜索或上下文链接调查一个原始用量操作。

`readConsoleOperation` 在平台作用域读取详情；`OperationDetailConsole` 接收分配、事件、账本各自的游标及安全返回路径。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 校验独立游标、读取精确操作；缺失时返回 notFound。 |

明细展示见 [操作组件](<../_components/README.md>)。
