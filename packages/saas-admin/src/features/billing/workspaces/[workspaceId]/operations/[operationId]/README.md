# 工作区用量操作详情

在工作区或指定资源目标内读取原用量操作，并保留返回历史的条件。

调用 `readConsoleOperation` 使用 target 作用域；与平台详情共用 `OperationDetailConsole` 展示分配、事件和账本证据。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 解析历史条件，构造精确目标、读取操作并处理 notFound。 |

证据展示见 [用量操作组件](<../../../../operations/_components/README.md>)；历史 URL 约定见 [计费历史服务](<../../../../../../../../saas-server/src/modules/administration/billing/history.ts>)。
