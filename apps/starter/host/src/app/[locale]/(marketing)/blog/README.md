# 博客页面

提供 `/blog` 列表、文章详情、作者与标签浏览以及分页。

页面和分享图片消费 application Blog reader 的统一内容投影；SEO 服务和 JSON-LD 描述同一内容事实，来源选择由内容层负责。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | blog 消息边界与正文留白 |
| [page.tsx](<page.tsx>) | 第一页列表与元数据 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 博客首页分享图片 |
| [_components/](<_components/README.md>) | 列表读取与卡片、分页、标签展示 |
| [_layouts/](<_layouts/README.md>) | 作者和标签索引的细线网格 |
| [[slug]/](<[slug]/README.md>) | 文章详情及数字列表页 |
| [authors/](<authors/README.md>) | 作者索引与作者文章列表 |
| [tags/](<tags/README.md>) | 标签索引与标签文章列表 |

内容来源和读取边界见[内容服务](<../../../../../../../../packages/saas-server/src/modules/content/README.md>)；URL 组织见[博客路由规则](<../../../../../../../../packages/saas-server/src/modules/content/blog-routing.ts>)。
