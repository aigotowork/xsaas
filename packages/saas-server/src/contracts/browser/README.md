# 私有浏览器契约

声明界面专用操作、准入和所需能力。原生 procedure 同时供 cookie HTTP 与保留的 Vinext Actions 使用，不进入 public/admin 发现文档。

[域根](index.ts)为每个域关联纯 `contractSource`、实现和 provider。选定应用生成返回原始数据的 `generated/browser/client.ts`；字符串 `serverAction` 默认还生成 `generated/browser/<group>.ts` 的同名 `*Action` HTTP 包装。原生 operation 的 `browserAction: false` 只省略该便利包装，完整 RPC client、路由、provider、准入和框架 `generated/actions` 保留。SPA 使用这些纯入口；没有 opt-out 的既有调用保持兼容。

HTTP 包装保留 `{data,serverError,validationErrors}`；原生字段错误按输入键嵌套，数组使用索引，消息放在 `_errors`。原始 client 继续返回原生数据或抛出带有清理后 problem 细节的错误。

账户的 `getMySessions` 使用必需 cookie 会话和 SETTINGS/user 限流，生成 `browser/sessions.ts` 的 `getMySessionsAction()`。返回领域的 [SelfSessionView](../../modules/account/model.ts)，保留已有解析结果中的浏览器、系统版本和设备厂商、型号；原始 UA、IP、用户、工作区和凭据不进入响应。公开 `listMySessions` 的精简 DTO 保持独立。

| 路径 | 职责 |
| --- | --- |
| [bootstrap.ts](bootstrap.ts)、[database-inspector.ts](database-inspector.ts) | 保持原地址的会话/配置及数据库检查 HTTP |
| [account.ts](account.ts)、[identity.ts](identity.ts)、[oauth-consent.ts](oauth-consent.ts)、[preferences.ts](preferences.ts) | 账户、认证、OAuth 同意与偏好 |
| [administration.ts](administration.ts)、[administration-types.ts](administration-types.ts)、[admin-identity.ts](admin-identity.ts) | 管理操作与原生身份操作 |
| [admin-console-reads.ts](admin-console-reads.ts)、[admin-finance-reads.ts](admin-finance-reads.ts) | 保留原生管理读取模型的界面组合 |
| [cms.ts](cms.ts)、[cms-types.ts](cms-types.ts)、[content.ts](content.ts) | CMS 编辑工作区、搜索和 SEO |
| [billing.ts](billing.ts)、[admin-billing.ts](admin-billing.ts)、[admin-promotions.ts](admin-promotions.ts) | 订阅及计费/营销管理 |
| [workspaces.ts](workspaces.ts)、[workspace-reads.ts](workspace-reads.ts)、[analytics-context.ts](analytics-context.ts) | 工作区命令、账单/商品/API key 原生读取及分析上下文 |
| [feedback.ts](feedback.ts)、[feedback-admin.ts](feedback-admin.ts)、[mail-compose.ts](mail-compose.ts)、[notifications.ts](notifications.ts) | 反馈、邮件和收件箱读取/标记 |

准入构造见 [browserOperation](../browser-operation.ts)，HTTP 投影规则见 [browser-http.ts](../browser-http.ts)。实现由[原生浏览器绑定](../../runtime/http/browser/operations/README.md)、[浏览器 HTTP](../../runtime/http/browser/README.md)和所属领域 router 提供；框架刷新由 [Vinext Actions](../../../../saas-vinext/src/actions/README.md)拥有。
