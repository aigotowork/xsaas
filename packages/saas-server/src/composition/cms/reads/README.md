# CMS 缓存读取与产物

将原生 CMS 读取接到当前数据库、请求复用和数据缓存，为公开页面与内容服务提供精简结果。

公开 blog/docs、CMS 内容网关及缓存失效流程消费这些读取；领域查询、渲染与导航规则来自 lib/cms。

| 路径 | 职责 |
| --- | --- |
| [entry.ts](<entry.ts>) | 条目/集合读取、直接新鲜读取与 locale 数据 |
| [navigation.ts](<navigation.ts>) | 导航树、图标、重定向和路径读取 |
| [tag.ts](<tag.ts>) | 标签读取及集合缓存 |
| [search.ts](<search.ts>) | 缓存中的全文检索结果 |
| [blog-entry-artifacts.ts](<blog-entry-artifacts.ts>) | 博客 HTML、目录和摘要产物 |
| [blog-list-artifacts.ts](<blog-list-artifacts.ts>) | 博客列表分页、作者与标签分面 |
| [current-docs-page.ts](<current-docs-page.ts>) | 当前文档路径解析与紧凑关系 |
| [docs-entry-artifacts.ts](<docs-entry-artifacts.ts>) | 文档 HTML、Markdown 与目录产物 |
| [warm-pages.ts](<warm-pages.ts>) | 变更后有界页面与 Markdown 预热 |

缓存约束见[边缘缓存设计](../../../../../../docs/runtime/edge-caching.md)，行为证据见[父级测试](../tests/README.md)。
