# 通知领域值

为 Service、Repo 以及调用者提供同一份无运行时载荷的值类型；相同数据形状从 [共享通知 schema](../../communications/schemas/notification.schema.ts) 推导，可信来源不同的命令保留独立语义。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 纯类型的公开入口 |
| [contracts.ts](contracts.ts) | Schema 推导类型及原生可信命令、收件箱投影与稳定错误码 |

不依赖 Service/Repo 契约或工厂。能力声明见 [通知 Service](../contracts.ts)，存储意图见 [NotificationRepo](../repository/contracts.ts)。
