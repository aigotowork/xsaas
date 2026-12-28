# Markdown 内容处理器

处理 `/markdown/[collection]/[...path]` 的公开文本请求和下载。

GET 先执行 Markdown 限流，再读取统一内容/Docs reader；沿用内容重定向，仅在完整 Markdown 投影可用时返回正文，区分不存在、表示不支持及来源失败。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 内容读取、重定向、Markdown 文档与缓存/下载响应头 |
| [route.test.ts](<route.test.ts>) | 覆盖 MDX、下载、分组不支持、缺失内容及 CMS 缓存标签 |

表示与下载构造见[Markdown 页面工具](<../../../../../../../../packages/saas-server/src/modules/content/representations/index.ts>)；来源规则见[内容服务](<../../../../../../../../packages/saas-server/src/modules/content/README.md>)。
