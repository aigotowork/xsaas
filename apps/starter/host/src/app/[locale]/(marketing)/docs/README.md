# 公开文档路由

提供统一内容文档与独立代码参考页，共享桌面/移动导航和搜索。

布局通过 Suspense 加载 DocsNavigationChrome；catch-all 读取统一 Docs reader，API/认证/MCP 参考直接消费原生声明及消息目录。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | docs 消息边界、导航占位与正文区域 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 文档入口分享图片 |
| [_components/](<_components/README.md>) | 导航、搜索、正文布局和 Markdown 操作 |
| [[[...slug]]/](<[[...slug]]/README.md>) | 文档根、分组、正文及重定向 |
| [api/](<api/README.md>) | 公共 OpenAPI 参考与错误说明 |
| [authentication/](<authentication/README.md>) | API 鉴权及 scope 指南 |
| [mcp/](<mcp/README.md>) | MCP 客户端连接指南 |

内容来源与统一读取见[内容服务](<../../../../../../../../packages/saas-server/src/modules/content/README.md>)；代码参考约定见[API 文档](<../../../../../../../../docs/api/README.md>)。
