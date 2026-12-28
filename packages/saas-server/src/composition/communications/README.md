# 通信能力装配

为邮件、反馈和通知服务提供当前存储、平台发送能力与管理身份。

HTTP/Actions、认证邮件、Worker 邮件事件及调度任务消费这些工厂；领域持久化和发送规则由各服务拥有。

| 路径 | 职责 |
| --- | --- |
| [email.ts](<email.ts>) | D1/R2、Email Sending、账户收件信息与事务邮件装配 |
| [feedback.ts](<feedback.ts>) | 反馈服务、管理员准入、联系邮件与通知衔接 |
| [notifications.ts](<notifications.ts>) | 通知与身份 Repo、Service 和同作用域会话装配 |
| [notifications-access.ts](notifications-access.ts) | cookie/bearer、实时管理员和个人身份接入 |
| [feedback-access.ts](feedback-access.ts)、[feedback-abuse.ts](feedback-abuse.ts) | 实时管理员、共享 KV 限流和 Turnstile 接入 |

通知与反馈查询分别由 [Notification Repo](../../modules/notifications/repository/README.md) 和 [Feedback Repo](../../modules/feedback/repository/README.md) 拥有，装配层只选择依赖。

领域入口见[邮件](../../modules/email/README.md)、[反馈](../../modules/feedback/README.md)和[通知](../../modules/notifications/README.md)。
