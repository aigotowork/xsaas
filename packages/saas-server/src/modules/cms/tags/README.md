# CMS 标签与本地化

提供标签读取、编辑、翻译和条目展示投影。由 [CMS 工厂](../factory.ts)与[应用标签读取](../../../composition/cms/reads/tag.ts)组合，存储和翻译能力通过端口提供。

| 文件 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 标签提供能力；读写存储依赖引用唯一 Repo 契约 |
| [types.ts](types.ts)、[schemas.ts](schemas.ts) | 标签操作参数、投影类型和校验 |
| [reader.ts](reader.ts) | 组合缓存列表、按 ID 和标签关联条目读取 |
| [mutations.ts](mutations.ts) | 标签及翻译写入，协调受影响条目缓存 |
| [localize-entry-tags.ts](localize-entry-tags.ts) | 为条目选择目标语言标签展示 |
| [mutations.test.ts](mutations.test.ts)、[localize-entry-tags.test.ts](localize-entry-tags.test.ts) | 写入与语言投影回归 |

统一内容来源通过父级 [tags.ts](../tags.ts)入口复用标签投影；实体与投影见 [model](../model/README.md)，存储实现见 [CMS Repo](../repository/README.md)，后台标签流程见 [CMS 指南](../../../../../../docs/admin-console/cms.md)。
