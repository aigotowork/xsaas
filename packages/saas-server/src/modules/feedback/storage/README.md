# Feedback 存储声明

[feedback-schema.ts](feedback-schema.ts) 拥有反馈提交和联系意图表。提交保留原始消息、来源、locale 与处理版本；联系只保存原始目标、通道和接受结果，正文继续属于 Email 或 Notifications。

[Feedback Repo](../repository/README.md) 执行幂等键仲裁、处理 CAS 和联系恢复状态写入，[服务](../README.md) 决定授权与跨通道调用。Actor 审计和已接受目标保留各自生命周期。

[基础 schema](../../../runtime/storage/schema.ts) 聚合声明供应用选择；不在此获取资源或改写历史。更改表前读 [迁移指南](../../../../../../docs/data/migrations.md)。
