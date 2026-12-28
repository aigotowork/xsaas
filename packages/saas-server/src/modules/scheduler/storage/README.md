# 调度任务存储声明

[scheduler-schema.ts](scheduler-schema.ts) 拥有持久化任务表、到期索引及类型与去重键的唯一约束。[Scheduler Repo](../repository/README.md) 负责查询和写入，[调度服务](../README.md) 保留 Queue 投递、重试和清理顺序。

[基础 schema](../../../runtime/storage/schema.ts) 将声明交给选定应用；本目录不取得数据库、Queue 或当前时钟。各应用分别保留和升级自己的迁移历史。
