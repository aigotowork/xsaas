# SEO 页面事实与输出

统一页面目录、可索引性决策、metadata / sitemap 和结构化数据，并提供有界响应检查。内容来源由 [Content](../content/README.md)提供，[应用装配](../../composition/seo/index.ts)选择请求范围能力；公开页面、机器文档和管理 SEO 工作台消费。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出站点、页面和内容类型的 JSON-LD 构造入口 |
| [json-ld.tsx](json-ld.tsx) | 站点身份、图节点、序列化和 JSON-LD 组件 |
| [blog-json-ld.ts](blog-json-ld.ts)、[docs-json-ld.ts](docs-json-ld.ts)、[faq-json-ld.ts](faq-json-ld.ts) | 博客、Docs 与可见 FAQ 的结构化投影 |
| [JSON-LD 测试](json-ld.test.ts)、[Docs 测试](docs-json-ld.test.ts)、[FAQ 测试](faq-json-ld.test.ts) | 结构化内容、语言和序列化回归 |
| [pages/](pages/README.md) | 页面 / 候选契约、目录、管理视图与读取服务 |
| [identity/](identity/README.md) | 纯候选 / 路径身份和路由归属入口 |
| [policy/](policy/README.md) | canonical、robots、语言与 sitemap 的纯决策 |
| [output/](output/README.md) | 框架 metadata 与 sitemap 产物投影 |
| [checks/](checks/README.md) | 规则输入和实际 HTTP / HTML / XML 观察 |

理解共同模型与现有支持边界看 [SEO 设计](../../../../../docs/seo/README.md)；修改精确接口进入各子目录原生声明。
