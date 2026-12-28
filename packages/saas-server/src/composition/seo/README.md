# SEO 能力装配

把内容来源、索引配置、翻译与抓取能力交给 SEO 页面和检查服务，并提供后台读取门面。

公开元数据、sitemap 和后台 SEO 工作台消费这里的能力；候选聚合及索引规则由 SEO 领域拥有。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 页面服务、来源读取、检查权限/限流与 fetch 装配 |
| [administration.ts](<administration.ts>) | 实时授权后的概览、目录和单页来源投影 |
| [tests/README.md](<tests/README.md>) | 后台查询门面的授权、来源和未知状态验证 |

原生接口见[SEO](../../modules/seo/README.md)，设计导航见[SEO 工程指南](../../../../../docs/seo/README.md)。
