# 固定目录版本详情

解析 collection、id 和 revision，显示一个确定版本的目录定义、规则与关联。

来自目录集合、关系和异常页的深链在这里汇合；`readCatalogDetail` 提供视图，`CatalogDetail` 呈现内容。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 校验目录身份，读取本地化详情；无效或不存在的版本返回 notFound。 |

界面分工见 [目录组件](<../../../_components/README.md>)；校验声明见 [目录身份 schema](<../../../../../../../../saas-server/src/modules/billing/schemas/catalog-console.schema.ts>)。
