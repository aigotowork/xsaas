# 原生浏览器操作

把私有 browser 契约绑定到已注入的领域能力，同时供 cookie RPC 与保留的 Vinext Actions 调用。本层不访问 Next 请求 API，也不执行框架页面刷新。

[browser 域根](../../../../contracts/browser/index.ts)声明实现、provider 和独立 Action completion；绑定通过统一 operationMiddleware 消费已准入的操作上下文。

| 路径 | 职责 |
| --- | --- |
| [administration/](administration/README.md) | 用户、团队、凭据、系统与配置管理 |
| [cms/](cms/README.md) | 内容编辑、导航、媒体与版本操作 |
| [content/](content/README.md) | 文档搜索和 SEO 检查 |
| [account.ts](account.ts)、[identity.ts](identity.ts)、[oauth-consent.ts](oauth-consent.ts)、[preferences.ts](preferences.ts) | 账户凭据、原生认证、OAuth 同意与偏好 |
| [billing.ts](billing.ts)、[admin-billing.ts](admin-billing.ts)、[admin-promotions.ts](admin-promotions.ts)、[admin-identity.ts](admin-identity.ts) | 订阅命令及计费、营销和身份管理 |
| [workspaces.ts](workspaces.ts)、[analytics-context.ts](analytics-context.ts) | 工作区操作与分析上下文同步 |
| [feedback.ts](feedback.ts)、[feedback-admin.ts](feedback-admin.ts)、[mail-compose.ts](mail-compose.ts)、[notifications.ts](notifications.ts) | 反馈、邮件和通知收件箱 |

变更准入或可信身份时读[操作上下文](../../../operation/operation.ts)与 [HTTP guidance](../../AGENTS.md)。业务效果留在服务，框架完成回调位于 [Vinext completion](../../../../../../saas-vinext/src/actions/completion/README.md)。
