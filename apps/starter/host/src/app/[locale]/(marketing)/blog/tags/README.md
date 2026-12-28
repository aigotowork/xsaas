# 博客标签索引

在 `/blog/tags` 展示已公开博客内容的标签集合。

页面调用 Blog reader 的 readCollection，用 HairlineGrid 展示标签入口及空态，提供列表元数据与 JSON-LD。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 标签集合读取与索引展示 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 标签索引分享图片 |
| [[slug]/](<[slug]/README.md>) | 标签文章列表及分页 |

内容集合由[内容服务](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)提供；网格布局见[博客布局](<../_layouts/README.md>)。
