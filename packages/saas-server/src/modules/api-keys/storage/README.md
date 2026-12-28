# API key 存储声明

为 [API key Repo](../repository/README.md) 提供凭据和审计表；密钥生成、实时权限和恢复路径由 [领域服务](../README.md) 拥有。

| 文件 | 职责 |
| --- | --- |
| [api-key-schema.ts](api-key-schema.ts) | 凭据 hash、显示元数据、受众和生命周期字段 |
| [api-key-events-schema.ts](api-key-events-schema.ts) | 保留事件发生时凭据摘要的审计事实 |

[基础 schema](../../../runtime/storage/schema.ts) 聚合原生表与关系；应用选择数据库和迁移历史。本目录不构造会话或缓存凭据。
