# 作者文章列表

承接指定作者的文章列表及规范作者路径跳转。

Blog reader 供应作者、文章和总页数；页面解析页码、校验作者并使用共享卡片/分页，非规范作者参数会跳转。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 作者列表、路径规范化、元数据与 JSON-LD |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 作者页面分享图片 |
| [[page]/](<[page]/README.md>) | 复用本页的分页路由 |

上级发现入口见[作者索引](<../README.md>)；共享展示见[博客组件](<../../_components/README.md>)。
