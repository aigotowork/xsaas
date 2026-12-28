# 页面 Markdown 表示

为公开页面提供 `.md` 路径、Accept 协商、机器发现链接、HTML 转换和缓存清理。Worker 请求分支消费轻量入口，实际页面转换按需加载；CMS 发布通过应用装配取得清理能力。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[request.ts](request.ts) | 对外工具和 Worker Markdown 请求分派 |
| [resolve-target.ts](resolve-target.ts)、[page-paths.ts](page-paths.ts) | 支持目标判定、语言和 HTML / Markdown URL 转换 |
| [accept-negotiation.ts](accept-negotiation.ts)、[markdown-alternate.ts](markdown-alternate.ts) | 表示协商与 Markdown alternate |
| [serve-page.ts](serve-page.ts)、[convert-html.ts](convert-html.ts) | 请求源 HTML、转换正文并形成 Markdown 响应 |
| [markdown-document.ts](markdown-document.ts)、[download-filename.ts](download-filename.ts) | 文档框架、单行文本与下载文件名 |
| [rewrite-links.ts](rewrite-links.ts)、[discovery-links.ts](discovery-links.ts) | 内容链接改写与 HTTP 发现关系 |
| [page-cache.ts](page-cache.ts)、[purge-page-cache.ts](purge-page-cache.ts)、[contracts.ts](contracts.ts) | 构建隔离缓存键及注入 KV 的清理能力 |
| [cache/](cache/README.md) | 应用获取缓存清理工厂的服务端入口 |
| [协商测试](accept-negotiation.test.ts)、[转换测试](convert-html.test.ts)、[清理测试](purge-page-cache.test.ts)等 `*.test.ts` | 路径、转换、文档、发现链接与缓存回归 |

内容来源的 Markdown 能力见 [MDX](../mdx/README.md)，缓存传播约束见[边缘缓存](../../../../../../docs/runtime/edge-caching.md)。
