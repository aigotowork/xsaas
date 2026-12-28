# SEO 输出投影

将已解析 SEO 决策投影成框架 metadata 和 sitemap 产物，由内容阅读器、页面 metadata 入口及 [sitemap 构造器](../../../../../../apps/starter/host/src/app/build-sitemap.ts)消费。来源收集与索引决策由相邻模块负责。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 对外导出 metadata 与 sitemap 构造入口 |
| [metadata.ts](metadata.ts) | title、canonical、语言、robots 和社交字段的框架投影 |
| [declared-page.ts](declared-page.ts) | 使用注入的代码页事实与 SEO 能力生成单页 metadata |
| [sitemap.ts](sitemap.ts) | 完整公开依据到有界 sitemap 产物，并拒绝冲突或不可用依据 |
| [metadata.test.ts](metadata.test.ts)、[declared-page.test.ts](declared-page.test.ts)、[sitemap.test.ts](sitemap.test.ts) | 字段投影、单页读取和 sitemap 序列化 / 容量回归 |

修改共同判断看 [policy](../policy/README.md)，页面事实 / 完整性看 [pages](../pages/README.md)；输出约束见[SEO 核心设计](../../../../../../docs/seo/core.md)。
