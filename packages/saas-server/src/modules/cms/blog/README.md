# CMS 博客分面页计数

为 CMS 博客列表的缓存产物计算标签页和作者页的分页数量，由[列表产物读取](../../../composition/cms/reads/blog-list-artifacts.ts)消费。

| 文件 | 职责 |
| --- | --- |
| [blog-facet-pages.ts](blog-facet-pages.ts) | 从条目摘要归集标签、作者路径，再复用博客分页规则计算页数 |

输入使用 [entry 类型](../entry/types.ts)，路径与页数规则来自 [blog-routing](../../content/blog-routing.ts)。统一内容来源的博客阅读与列表入口见 [Content Blog](../../content/blog/README.md)。
