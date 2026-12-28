# Notifications 存储声明

[notification-schema.ts](notification-schema.ts) 拥有不可变发布和个人收据表。发布保留来源幂等键、原始接收对象/正文与到期事实；收据按 publication/user 唯一保存首次已读时间，账户或发布删除沿原生外键清理。

[Notifications Repo](../repository/README.md) 在同一 batch 提交固定接收人和发布，执行收件箱查询及清理；[服务](../README.md) 决定实时权限、收件人与保留规则。

[基础 schema](../../../runtime/storage/schema.ts) 汇总表与关系，应用选择数据库及其历史。本目录不解析当前 session、不取得 binding，也不重建已发布收据。
