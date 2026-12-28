# CMS 条目与版本

拥有条目读取、编辑、翻译组、发布协调和版本恢复。由 [CMS 工厂](../factory.ts)与[应用装配](../../../composition/cms/index.ts)组合；存储、时钟、缓存、搜索、媒体和翻译均由依赖提供。

| 文件 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 提供的条目 / 版本能力；持久化依赖引用唯一 Repo 契约 |
| [index.ts](index.ts)、[types.ts](types.ts)、[schemas.ts](schemas.ts) | 读取投影类型、操作类型与参数校验 |
| [reader.ts](reader.ts) | 组合新鲜读取、缓存读取与按 ID 查询 |
| [mutations.ts](mutations.ts) | 创建、编辑、删除及翻译操作的编排 |
| [publishing.ts](publishing.ts) | 发布状态、计划同步及提交后的发布效果 |
| [slug-group.ts](slug-group.ts) | 翻译组 slug 冲突判断与组搜索同步 |
| [versions.ts](versions.ts)、[version-history.ts](version-history.ts) | 版本读取、恢复、记录与裁剪 |
| [helpers.ts](helpers.ts)、[resolve-localized-entry.ts](resolve-localized-entry.ts) | 字段 / 发布日期规则与本地化条目选择 |
| [读取测试](reader.test.ts)、[写入测试](mutations.test.ts)、[版本测试](versions.test.ts)等 `*.test.ts` | 规则、发布、恢复和依赖隔离回归 |

修改编辑行为看 [CMS 模型](../../../../../../docs/admin-console/cms.md)；定时计划消费看 [publishing](../publishing/README.md)，实体与读取投影看 [model](../model/README.md)，存储契约与实现看 [CMS Repo](../repository/README.md)。
