# CMS 存储声明

为 [CMS Repo](../repository/README.md) 提供内容、媒体、标签和导航的持久化声明。发布、版本和树规则由原生服务拥有。

| 文件 | 职责 |
| --- | --- |
| [cms-schema.ts](cms-schema.ts) | 内容/版本、媒体引用、标签关联、导航节点与重定向表 |
| [custom-schema.sql](custom-schema.sql) | Drizzle snapshot 无法表达的既有 FTS5 虚拟表输入 |

[基础 schema](../../../runtime/storage/schema.ts) 汇总表与关系；应用选择 schema 和迁移历史。更改存储前读 [迁移指南](../../../../../../docs/data/migrations.md)，不得把目录调整当作重建数据库的授权。

持久化声明直接引用纯领域模型，不经服务聚合入口。导航键保留原有 `$type<CmsNavigationKey>()` 约束；SQL 文本列不依赖当前应用是否选装导航，空导航配置同样可以加载继承的基座表。实际导航输入继续由应用配置与领域校验拥有。
