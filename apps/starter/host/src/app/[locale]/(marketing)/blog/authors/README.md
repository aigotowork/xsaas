# 博客作者索引

在 `/blog/authors` 展示统一内容集合中的作者及其文章入口。

服务器页面调用 Blog reader 的 readCollection，使用 HairlineGrid 组织作者卡片，元数据与 JSON-LD 描述作者索引。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 读取作者集合、空态和索引展示 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 作者索引分享图片 |
| [[authorId]/](<[authorId]/README.md>) | 作者文章列表及分页 |

数据来源见[内容服务](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)；网格布局见[博客布局](<../_layouts/README.md>)。
