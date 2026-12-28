# 可发现的检查输入

每个领域文件导出 `databaseQueryInputs`，由父级输入模块在构建时收集。Repo 检查声明引用同一对象；目录从其 Zod 字段派生表单，服务端用同一 schema 校验。

| 文件 | 参数拥有者 |
| --- | --- |
| [scheduler.ts](scheduler.ts) | 待投递任务类型、时间与限额 |
| [teams.ts](teams.ts) | 团队范围与限额 |
| [notifications.ts](notifications.ts) | 个人收件箱、未读及游标 |
| [billing.ts](billing.ts) | 工作区余额与履约筛选 |
| [features.ts](features.ts) | 开关变更筛选 |

这里只包含浏览器安全的校验与展示提示，不导入 Repo 或数据库。扩展流程见 [检查设计](../../../../../../../docs/data/inspection.md#repo-查询发现与唯一事实源)。
