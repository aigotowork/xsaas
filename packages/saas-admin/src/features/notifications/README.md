# 站内通知管理

提供站内通知编写、收件人预览、发布记录和单条通知的收件范围与数量。

[screen.tsx](<screen.tsx>) 经 [通知装配](<../../../../saas-server/src/composition/communications/notifications.ts>) 读取发布历史；客户端通过 notification-admin Actions 预览、发布及按请求键找回结果。userId 查询参数保留固定收件上下文。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员入口、初始通知命令与 cursor 历史 |
| [layout.tsx](<../../app.tsx>) | 通知工作区客户端消息范围 |
| [error.tsx](<../../runtime/route-data.tsx>) | 服务端读取失败后的重试边界 |
| [navigation.ts](<navigation.ts>) | 固定用户与 cursor 范围的查询序列化 |
| [_components/](<_components/README.md>) | 编辑、发布记录和详情展示 |
| [_layouts/](<_layouts/README.md>) | 通知内容区域排列 |
| [[notificationId]/](<[notificationId]/README.md>) | 单次通知的详情和返回入口 |

发布、收件快照与幂等语义见 [通知设计](<../../../../../docs/communications/notifications.md>)；输入见 [通知 schema](<../../../../saas-server/src/modules/communications/schemas/notification.schema.ts>)。
