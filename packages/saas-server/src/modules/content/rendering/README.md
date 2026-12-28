# 内容正文呈现入口

为公开 Blog 和 Docs 页面暴露服务端 `ContentBody`。父模块[正文实现](../render-body.tsx)按内容格式选择 CMS HTML 或编译 MDX 正文，读取能力来自构建产物加载器。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 对页面导出 `ContentBody` |
| [components/](components/README.md) | CMS HTML 正文的私有展示组件 |

MDX 加载与组件集见 [mdx](../mdx/README.md)，CMS HTML 的生产者见 [CMS rendering](../../cms/rendering/README.md)。
