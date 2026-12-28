# 后台基础能力装配

为后台数据库工具与系统维护选择当前 D1、配置、翻译和 Cloudflare 适配器。

数据库页面、私有 HTTP 与管理操作取得这里的原生能力；管理传输总入口由父级 admin.ts 拥有。

| 路径 | 职责 |
| --- | --- |
| [database-inspector.ts](<database-inspector.ts>) | 数据库场景、领域读取、时钟与翻译装配 |
| [database-studio.ts](<database-studio.ts>) | Studio 执行器与 D1 会话装配 |
| [system.ts](<system.ts>) | Workers/KV、CMS、索引和 Zone 维护能力装配 |

原生边界见[管理服务](../../modules/administration/README.md)；HTTP 总装配见[admin.ts](../admin.ts)。
