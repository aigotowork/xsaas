# 正文目录导航

为博客文章与 Docs 侧栏展示嵌套标题树和当前阅读章节。

Blog 详情直接消费 ContentTableOfContentsNav；DocsOnThisPageNav 为它供应本地化标签。标题树类型由 CMS rendering 提供。

| 路径 | 职责 |
| --- | --- |
| [content-table-of-contents-nav.tsx](<content-table-of-contents-nav.tsx>) | 递归目录链接、滚动定位与当前章节追踪 |

文档侧消费者见[DocsOnThisPageNav](<../../docs/_components/docs-on-this-page-nav.tsx>)；标题数据与正文从[内容读取边界](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)进入。
