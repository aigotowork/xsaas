# 邮件、通知与反馈输入

保存通信命令、供应商事件、收件箱查询和反馈输入，供契约、表单及服务复用。投递、收件人与权限决定、持久化和重试由各通信服务负责。

| 文件 | 职责 |
| --- | --- |
| [email.schema.ts](email.schema.ts) | 邮件发送、回复、编辑和活动查询 |
| [email-event.schema.ts](email-event.schema.ts) | 供应商投递与队列事件 |
| [email-inbox.schema.ts](email-inbox.schema.ts) | 会话、内容与收件箱查询 |
| [notification.schema.ts](notification.schema.ts) | 通知发布、接收对象与分页输入 |
| [feedback.schema.ts](feedback.schema.ts) | 公开反馈、员工处理和联系输入 |

反馈组合复用邮件和通知声明，不复制消息上限。长期设计见 [通信](../../../../../../docs/communications/README.md)；HTTP 表达见 [api schemas](../../api/schemas/README.md)，返回 [共享校验](../../../contracts/schemas/README.md)。
