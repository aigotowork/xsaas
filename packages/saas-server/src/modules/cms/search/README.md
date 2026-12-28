# CMS 搜索与索引

为 CMS 内容提供搜索、索引同步和重建，并保留代码 Docs 路由的搜索入口。由[应用搜索装配](../../../composition/cms/search.ts)注入存储及缓存读取，统一 Docs 搜索组合这些能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 搜索入口、提供能力及注入依赖 |
| [cms-search.ts](cms-search.ts) | 搜索查询、条目索引同步和分块重建 |
| [selectors.ts](selectors.ts) | 可搜索集合、正文规范化、FTS 查询与标签选择 |
| [search-tokens.ts](search-tokens.ts) | 查询 / 索引分词和前缀匹配；客户端可直接消费 |
| [docs-route-search.ts](docs-route-search.ts) | 搜索代码声明的 Docs 参考路由 |
| [服务测试](cms-search.test.ts)、[路由测试](docs-route-search.test.ts)、[分词测试](search-tokens.test.ts) | 索引、路由排序和多语言分词回归 |

D1 索引 I/O 与原子替换见 [CMS Repo](../repository/README.md)，共享索引 / 结果表示见 [model](../model/README.md)，跨文件与 CMS 的搜索合并见 [Content Docs](../../content/docs/README.md)。
