# SEO 管理输入

保存页面目录、检查请求和后台 URL 参数的共享声明，不执行抓取、发布或索引策略。

| 文件 | 职责 |
| --- | --- |
| [seo.schema.ts](seo.schema.ts) | 页面候选、来源引用与目录查询 |
| [seo-check.schema.ts](seo-check.schema.ts) | 页面和 sitemap 检查输入 |
| [admin-seo-query.schema.ts](admin-seo-query.schema.ts) | 后台搜索参数与原生查询转换 |
| [admin-seo-query.schema.test.ts](admin-seo-query.schema.test.ts) | URL 参数转换与输入边界 |

业务实现见 [SEO](../README.md)，文档搜索输入仍由根目录的 [docs-search](../../../contracts/schemas/docs-search.schema.ts) 拥有。返回 [共享校验](../../../contracts/schemas/README.md)。
