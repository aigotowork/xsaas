# 统一博客阅读

将文件与 CMS 的内容摘要组织成博客正文、列表、作者 / 标签分面和 SEO 页面事实。由[博客应用装配](../../../composition/content/blog.ts)注入 `ContentService` 与 SEO 能力，公开博客页面消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | BlogReader 工厂、集合 / 列表结果与读取能力 |
| [service.ts](service.ts) | 集合、正文和元数据读取及重定向处理 |
| [listing.ts](listing.ts) | 分页列表读取与列表 / 缺页元数据 |
| [selectors.ts](selectors.ts) | 排序、作者 / 标签归集、分面选择与正文路径 |
| [author-route.ts](author-route.ts) | CMS / MDX 和博客路由共用的作者 slug / ID 表达与 legacy ID 解析 |
| [page-facts.ts](page-facts.ts) | 从同一摘要生成列表、分面和分页的 SEO 事实 |
| [test-fixtures.ts](test-fixtures.ts) | 博客摘要、作者与标签测试数据 |
| [选择测试](selectors.test.ts)、[服务测试](service.test.ts)、[来源测试](provider.test.ts) | 分面、路由、语言和来源行为回归 |

来源读取见 [sources](../sources/README.md)，页面目录与索引决策见 [SEO pages](../../seo/pages/README.md)；博客发布操作见[内容指南](../../../../../../apps/starter/content/README.md)。
