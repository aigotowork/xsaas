# 数据库管理原生协议

保留浏览器 Studio 与 D1 之间的私有查询端点。数据库管理页面本身由后台 SPA 挂载共享 Studio 界面。

| 路径 | 职责 |
| --- | --- |
| [query/](<query/README.md>) | 经 cookie、管理员及同源准入的 JSON 查询协议 |

界面入口见[后台数据库功能](<../../../../../../../../../../packages/saas-admin/src/features/database/README.md>)；执行装配见[Database Studio](<../../../../../../../../../../packages/saas-server/src/composition/admin/database-studio.ts>)。
