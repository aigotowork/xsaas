# Notifications

拥有不可变发布、固定接收人快照和个人已读行为。调用者通过 [index.ts](index.ts) 获取 Service 工厂及所需的管理、收件箱、发布或维护能力。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | Service 能力及 Repo/access/clock 依赖的唯一声明 |
| [model/](model/README.md) | 跨层领域值和从共享 schema 推导的投影 |
| [policy/](policy/README.md) | Service 与 Repo 共享的纯上限和时长 |
| [service.ts](service.ts) | 发布、幂等重放、管理与提交恢复 |
| [inbox.ts](inbox.ts) | 个人语言选择、分页及已读行为 |
| [rules.ts](rules.ts)、[rules.test.ts](rules.test.ts) | 规范化、校验、目标限制与游标规则 |
| [repository.ts](repository.ts) | 把存储异常转换成稳定领域失败 |
| [tests/](tests/README.md) | 注入 Repo、身份和时钟的服务行为测试 |

[application 装配](../../composition/communications/notifications.ts) 选择同作用域的 [Repo](repository/README.md) 与请求 access。Service 仅 type-import Repo 契约，不获取数据库或请求身份。

[服务协作](../../../../../docs/communications/notification-service.md) 说明完整调用路径，[通知设计](../../../../../docs/communications/notifications.md) 拥有快照、重放与保留语义，[Repo 设计](../../../../../docs/data/repository-contracts.md) 解释分层及唯一声明。
