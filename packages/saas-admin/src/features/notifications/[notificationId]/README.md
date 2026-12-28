# 通知详情入口

按通知 ID 检查单次发布的内容、收件范围与数量，并提供返回通知集合或反馈上下文的入口。

[发布记录](<../_components/notification-records.tsx>) 导航至此；页面调用通知 admin.inspect，将缺失对象映射为 notFound，复用 NotificationDetail 与 NotificationFrame。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 详情读取、缺失处理及上下文返回链接 |

详情展示见 [NotificationDetail](<../_components/notification-detail.tsx>)；发布及收件范围模型见 [通知设计](<../../../../../../docs/communications/notifications.md>)。
