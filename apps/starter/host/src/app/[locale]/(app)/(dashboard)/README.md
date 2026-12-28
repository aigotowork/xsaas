# 业务工作区宿主组

保留 Dashboard 生产请求的会话准入。应用内容、消息、导航和业务 HTTP 读取由同一个产品 React 入口拥有。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 匿名请求按既有策略跳转本地化首页 |
| [dashboard/](<dashboard/README.md>) | Dashboard 根路径与后代的单一 catch-all |

实际页面见[产品路由](<../../../../../../client/src/routes.tsx>)；挂载边界见[ProductWorkspacePage](<../../_components/runtime/product-workspace-page.tsx>)。
