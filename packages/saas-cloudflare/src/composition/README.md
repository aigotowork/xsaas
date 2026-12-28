# 平台能力装配

选择 Cloudflare Zone、Workers Cache 和外部资源目录的部署依赖。

Worker 页面缓存、CMS 清理与后台系统工具消费这里的能力；公开资源投影只保留可展示的身份和管理链接。

| 路径 | 职责 |
| --- | --- |
| [cloudflare.ts](<cloudflare.ts>) | Cloudflare Zone purge 客户端与 KV 协调依赖 |
| [edge.ts](<edge.ts>) | HTML 缓存及 Workers Cache 管理能力 |
| [external-resources.ts](<external-resources.ts>) | 按部署配置投影外部资源目录并请求内复用 |
| [tests/README.md](<tests/README.md>) | 外部资源投影的敏感字段边界验证 |

原生缓存规则见[edge](../edge/README.md)，资源模型见[external-resources](../../../saas-server/src/modules/external-resources/README.md)。
