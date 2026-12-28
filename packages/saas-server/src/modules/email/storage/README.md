# Email 存储声明

[email-schema.ts](email-schema.ts) 拥有会话、消息、幂等请求、附件、提交尝试和供应商投递事件表。消息保留私有内容的 R2 引用、工作 claim、内容期限和清理清单；数据库声明不保存第二份发送流程。

[Email Repo](../repository/README.md) 使用声明完成原子接受、claim 和状态投影，[Email 服务](../README.md) 决定 provider、Queue、R2 的调用顺序与恢复。原始内容与投递观察保持分开，供应商接受不等于最终投递。

[基础 schema](../../../runtime/storage/schema.ts) 汇总表与关系；本目录不取得 binding 或执行迁移，各应用历史遵循 [迁移指南](../../../../../../docs/data/migrations.md)。
