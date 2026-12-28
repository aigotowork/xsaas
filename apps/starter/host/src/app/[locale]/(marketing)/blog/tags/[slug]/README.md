# 标签文章列表

承接指定标签的博客列表，支持页码参数和标签不存在的 404。

页面调用 Blog reader 的 readListing，消费标签、文章和总页数；复用博客卡片与分页并生成标签 JSON-LD。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 标签列表、页码解析、元数据与空态 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 标签页面分享图片 |
| [[page]/](<[page]/README.md>) | 复用标签页的分页入口 |

上级入口见[标签索引](<../README.md>)；列表展示见[博客组件](<../../_components/README.md>)。
