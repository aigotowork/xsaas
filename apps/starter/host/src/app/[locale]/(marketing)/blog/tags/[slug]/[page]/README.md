# 标签列表分页入口

承接 `/blog/tags/[slug]/[page]`，复用指定标签的文章列表。

App Router 传入 slug 和 page；父页统一执行页码处理、内容读取、元数据与列表渲染。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 重新导出父页 default 与 generateMetadata |

行为实现进入[标签列表](<../README.md>)；分页 URL 见[博客路由规则](<../../../../../../../../../../../packages/saas-server/src/modules/content/blog-routing.ts>)。
