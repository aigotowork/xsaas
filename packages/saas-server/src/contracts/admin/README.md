# 管理操作契约

声明内部管理 API 的操作、scope、输入输出与上下文需求，保持独立的管理文档和消费者。

[管理 routes](../../runtime/http/admin/routes/README.md)实现声明；adminContractDomains 驱动生成挂载、Actions 与管理 SDK/CLI，CMS 域在此选择开关。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 管理域注册、能力提供者、完成回调及合并契约 |
| [users.ts](<users.ts>)、[blocked-emails.ts](<blocked-emails.ts>)、[oauth-apps.ts](<oauth-apps.ts>) | 用户、邮箱拦截和 OAuth 应用管理 |
| [cms.ts](<cms.ts>)、[system.ts](<system.ts>) | CMS 内容管理与平台维护 |
| [teams.ts](<teams.ts>) | 团队订阅管理 |
| [promotion.ts](<promotion.ts>) | 营销活动、奖励、折扣资源和兑换码管理 |
| [feedback.ts](<feedback.ts>)、[mail.ts](<mail.ts>)、[notifications.ts](<notifications.ts>) | 反馈处理、邮件及通知管理 |

准入策略见[adminOperation](../admin-operation.ts)，内部 scope 目录见[admin-scopes](../../runtime/operation/admin-scopes.ts)。
