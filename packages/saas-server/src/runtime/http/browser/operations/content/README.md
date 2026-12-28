# 内容与 SEO 浏览器操作

将文档搜索和 SEO 检查绑定到 browser content 契约。

生成的 cookie HTTP 与 content Actions 调用[index](index.ts)；上下文提供 DocsReader 与 SeoCheckService，搜索和检查规则由所属领域实现。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 声明上下文并合并两个 router |
| [docs.ts](<docs.ts>) | 文档搜索及结果投影 |
| [seo.ts](<seo.ts>) | 页面和 sitemap 检查 |

接口见[content 契约](../../../../../contracts/browser/content.ts)，装配见[内容应用](../../../../../composition/content/README.md)与[SEO 应用](../../../../../composition/seo/README.md)。
