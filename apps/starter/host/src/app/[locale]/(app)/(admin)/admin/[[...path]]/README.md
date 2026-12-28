# 后台应用挂载

承接本地化 `/admin` 根路径及后代页面的直达和刷新。页面重新导出共享宿主边界，先检查实时管理员身份，再挂载后台 React 入口。

宿主只传入 locale；应用入口拥有内部路由、消息、提供者和业务 HTTP 读取。数据库查询及邮件正文下载仍由旁侧原生 handler 接管。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 把框架参数交给 AdminWorkspacePage |

准入实现见[AdminWorkspacePage](<../../../../_components/runtime/admin-workspace-page.tsx>)；应用入口见[同源 React 应用](<../../../../../../../../admin/src/app.tsx>)。
