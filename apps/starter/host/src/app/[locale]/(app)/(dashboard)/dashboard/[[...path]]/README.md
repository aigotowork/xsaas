# Dashboard 应用挂载

承接本地化 `/dashboard` 根路径及后代页面的直达和刷新。页面重新导出共享宿主边界，先检查真实会话，再挂载产品 React 入口。

宿主只传入 locale；应用入口拥有内部路由、消息、提供者和业务 HTTP 读取。未知工作区路径交给产品路由的恢复界面。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 把框架参数交给 ProductWorkspacePage |

准入实现见[ProductWorkspacePage](<../../../../_components/runtime/product-workspace-page.tsx>)；应用入口见[同源 React 应用](<../../../../../../../../client/src/app.tsx>)。
