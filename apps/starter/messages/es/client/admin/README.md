# 西班牙语后台消息

为管理页面、CMS 编辑器和服务端操作反馈提供 `Client.Admin.*` 文案。后台跟随 URL locale；机器标识、日志与用户编写内容保留原值。

| 路径 | 职责 |
| --- | --- |
| [billing/](billing/README.md) | 商品目录、客户资产、交易和异常处理工作台的独立消息资源 |
| [shell.json](shell.json) | 后台侧栏、导航和外框 |
| [analytics.json](analytics.json)、[config.json](config.json)、[resources.json](resources.json) | 分析场景与投递观察、配置就绪状态和运行资源说明 |
| [billing.json](billing.json) | Client.Admin.Billing 主 namespace 的目录、资产与履约通用标签 |
| [users.json](users.json)、[user-detail.json](user-detail.json)、[teams.json](teams.json) | 用户和团队管理及用户详情操作 |
| [blocked-emails.json](blocked-emails.json) | 注册邮箱与域名封锁的输入、预览和撤销提示 |
| [customer-api-keys.json](customer-api-keys.json)、[oauth-apps.json](oauth-apps.json) | 客户 API Key 排查及 OAuth 客户端可信标记管理 |
| [cms.json](cms.json)、[cms-labels.json](cms-labels.json)、[cms-tools.json](cms-tools.json) | 内容条目、集合名称、媒体、导航与图标选择 |
| [editor.json](editor.json)、[icon-errors.json](icon-errors.json) | 富文本编辑器工具与图标资源加载失败 |
| [database.json](database.json)、[database-explorer.json](database-explorer.json) | 数据库只读浏览与查询工作区 |
| [database-dictionary.json](database-dictionary.json)、[database-scenarios.json](database-scenarios.json) | 数据库表字段说明及只读查询场景说明 |
| [feedback-inbox.json](feedback-inbox.json) | 客户反馈收件箱、过滤和详情 |
| [feedback.json](feedback.json)、[system-feedback.json](system-feedback.json) | 共享领域拒绝与系统维护操作的可展示结果 |
| [mail-inbox.json](mail-inbox.json)、[mail-outbound.json](mail-outbound.json)、[mail-operations.json](mail-operations.json) | 来信阅读、发信回执与邮件维护 |
| [operations.json](operations.json) | 内部 API、调试工具和调度任务界面 |
| [seo.json](seo.json) | SEO 状态、页面和诊断界面 |

浏览器范围由 [provider scopes](../../../../../../packages/i18n/src/client-namespaces.ts)选择；后台与服务错误使用 [统一翻译入口](../../../../../../packages/i18n/src/README.md)。修改消息及译文前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
