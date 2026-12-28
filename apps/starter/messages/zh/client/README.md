# 简体中文 Client 消息

保存 `Client.*` namespace；由浏览器组件、服务端页面和消息化错误共同消费。[CLIENT_MESSAGE_SCOPES](../../../../../packages/i18n/src/client-namespaces.ts)决定 provider 序列化哪些消息，`Client` 前缀本身不代表仅在浏览器使用。

| 路径 | 职责 |
| --- | --- |
| [admin/](admin/README.md) | 管理后台、编辑器及操作反馈 |
| [auth/](auth/README.md) | 登录、注册、密码恢复及验证 |
| [dashboard/](dashboard/README.md) | 工作区、团队和客户账单 |
| [docs/](docs/README.md) | 产品文档与 API/MCP 参考界面 |
| [promotion/](promotion/README.md) | 营销管理与客户奖励、兑换和结账反馈 |
| [public-site/](public-site/README.md) | 公共页交互和错误发现界面 |
| [settings/](settings/README.md) | 资料、安全、会话及集成设置 |
| [common.json](common.json)、[data-table.json](data-table.json)、[pagination.json](pagination.json) | 共享操作、表格列显隐与分页控件 |
| [errors.json](errors.json)、[validation.json](validation.json) | 可展示错误和输入校验消息，亦供服务端错误边界使用 |
| [nav.json](nav.json)、[sidebar.json](sidebar.json)、[locale-switcher.json](locale-switcher.json)、[theme-switch.json](theme-switch.json) | 站内导航、工作区侧栏、语言与主题切换 |
| [api-scopes.json](api-scopes.json)、[api-scope-summary.json](api-scope-summary.json) | API scope 名称与授权摘要 |
| [mcp.json](mcp.json)、[rest-api.json](rest-api.json)、[oauth.json](oauth.json) | 集成入口、请求示例和 OAuth 授权同意 |
| [analytics-consent.json](analytics-consent.json)、[feedback.json](feedback.json)、[notifications.json](notifications.json) | 分析同意、反馈表单和通知收件箱及管理 |
| [billing-platform.json](billing-platform.json) | 客户购买、订阅与履约历史界面 |
| [blog.json](blog.json)、[landing.json](landing.json)、[github-stars.json](github-stars.json) | 博客缺失反馈、首页 CTA/终端演示和 GitHub 星标控件 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../docs/i18n/translation-review.md)。
