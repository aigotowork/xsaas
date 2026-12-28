# 文件内容校验

为仓库内可发布文章定义有界 frontmatter、公开作者和标签注册表。

tools/content 在构建与分析时校验，内容运行时复用输出类型；CMS 作者账户与文件作者注册表保持各自来源。

| 路径 | 职责 |
| --- | --- |
| [frontmatter.ts](<frontmatter.ts>) | 稳定 ID、路径、发布时间、图片、SEO 和发现策略 |
| [limits.ts](<limits.ts>) | 文件内容的路径、资源和注册表界限 |
| [registry.ts](<registry.ts>) | 作者与标签的输入及输出类型 |

文章维护见[内容指南](../../../../../../apps/starter/content/README.md)，构建消费见[tools/content](../../../../../tooling/src/build/content/README.md)。
