# 公开站点声明

维护公开页面、产品文档路由和 FAQ 静态条目。路由目录由页面、内容发现和 SEO 共同消费；需要翻译类型的模块不与纯缓存叶子合成入口。

| 文件 | 职责 |
| --- | --- |
| [public-routes.ts](public-routes.ts)、[public-routes.test.ts](public-routes.test.ts) | 静态公开页面路由与一致性测试 |
| [docs-routes.ts](docs-routes.ts)、[docs-routes.test.ts](docs-routes.test.ts) | 产品文档路由目录与测试 |
| [faq.ts](faq.ts) | 页面和结构化数据共用 FAQ 声明 |

页面实现仍由 app 拥有，文章读取由 content 服务负责；设计见 [公开站点](../../../../../docs/public-site/README.md)。返回[产品声明](../README.md)。
