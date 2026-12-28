# CMS 定时发布消费

根据条目当前版本和计划时间消费定时发布消息，区分首次发布、重复消息效果修复和过期计划跳过。由 [CMS 工厂](../factory.ts)组合，并通过[发布应用装配](../../../composition/cms/authoring/publishing.ts)连接计划能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出发布、定时消费者和版本历史工厂及能力类型 |
| [cms-scheduled-publishing.ts](cms-scheduled-publishing.ts) | 纯计划选择器与条件写入 / 发布效果调用 |
| [cms-scheduled-publishing.test.ts](cms-scheduled-publishing.test.ts) | 计划令牌、时间、重复消息和效果失败回归 |

条目发布实现见 [entry](../entry/README.md)，任务调度由 [scheduler](../../scheduler/README.md)拥有；发布与缓存语义见 [CMS SEO](../../../../../../docs/seo/cms.md)。
