# 账户设置宿主组

组织生产 `/settings` 路径的准入与应用挂载。设置业务由产品 SPA 消费真实 HTTP 操作，宿主只供应 locale。

| 路径 | 职责 |
| --- | --- |
| [settings/](<settings/README.md>) | 会话准入、根路径及后代深层链接 |

实际页面见[产品路由](<../../../../../../client/src/routes.tsx>)；通用边界见[ProductWorkspacePage](<../../_components/runtime/product-workspace-page.tsx>)。
