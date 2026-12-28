# 数据库检查工作台

组合 Prisma Studio、数据库字典、预设场景和关系探索视图。

[screen.tsx](<screen.tsx>) 鉴权后读取 db 字典和数据库检查服务的场景/图目录；客户端按 inspector URL 状态切换工具，Studio 通过本地 query 路由访问 D1。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员入口、字典和场景/关系图初始数据 |
| [layout.tsx](<../../app.tsx>) | 数据库工具客户端消息范围 |
| [studio.client.tsx](<studio.client.tsx>) | 仅浏览器加载 Prisma Studio 与 SQLite BFF adapter |
| [_components/](<_components/README.md>) | 工具切换、字典、场景和关系探索 |
| [_layouts/](<_layouts/README.md>) | 页面上下文与探索器面板布局 |
| [query/](<query/README.md>) | Studio 的同源管理员查询桥 |
| `explore/`、`scenarios/` | 空的结构占位；当前对应视图由 `_components` 承载 |

检查模型见 [数据库检查指南](<../../../../../docs/data/inspection.md>)；Studio 读写和授权边界见 [Studio 指南](<../../../../../docs/data/studio.md>)。
