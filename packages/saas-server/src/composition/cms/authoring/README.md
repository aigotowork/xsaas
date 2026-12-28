# CMS 编辑能力装配

为翻译、图标、版本历史与发布流程注入平台和副作用依赖。

父级 CmsService、CMS 管理与 scheduler 消费这些工厂；发布决定与版本规则由原生 CMS 领域拥有。

| 路径 | 职责 |
| --- | --- |
| [ai.ts](<ai.ts>) | AI 翻译与图标服务的模型/配置选择 |
| [history.ts](<history.ts>) | 版本历史与 D1 版本存储组装 |
| [publishing.ts](<publishing.ts>) | 发布日程、版本、索引、缓存与调度能力组装 |

原生能力见[CMS publishing](../../../modules/cms/publishing/README.md)，操作接入见[CMS procedures](../../../runtime/http/browser/operations/cms/README.md)。
