# Analytics 存储声明

[analytics-schema.ts](analytics-schema.ts) 拥有 consent context、来源关联和投递 outbox 的唯一表声明。Context 保存撤销与过期事实；outbox 保存事件、尝试、claim、诊断和清理期限；来源关联单独保存有界有效期。

[Analytics Repo](../repository/README.md) 使用这些表执行条件 claim、替换和清理，[领域服务](../README.md) 决定同意、映射与投递规则。本目录不调用第三方，也不选择当前数据库。

[基础 schema](../../../runtime/storage/schema.ts) 汇总表与关系，应用显式选择 schema 和迁移历史。字段变化进入 [迁移流程](../../../../../../docs/data/migrations.md)，不能在此重排应用历史。
