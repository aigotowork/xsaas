# 分析服务与交付

管理同意上下文、可靠事件 outbox、发送、恢复与管理诊断，保留未知远端结果。

[分析应用](../../../composition/analytics/README.md)注入配置、时钟、存储、Queue 和 transport；生产者及 scheduler 消费这些原生能力。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>)、[contracts.ts](<contracts.ts>)、[ports.ts](<ports.ts>) | 公开工厂、服务能力和外部端口 |
| [service.ts](<service.ts>) | 组合上下文、事件、交付和状态能力 |
| [context.ts](<context.ts>) | 同意修订、可信身份及来源关联 |
| [producer.ts](<producer.ts>) | 资格检查、原始事实固定及 outbox 入库 |
| [policy](../policy/README.md) | 纯交付状态、重试、身份和 MP 映射规则 |
| [sender.ts](<sender.ts>) | claim 后重验同意、发送和结果记录 |
| [maintenance.ts](<maintenance.ts>) | 有界恢复及 Queue 唤醒 |
| [status.ts](<status.ts>) | 后台安全交付诊断 |
| [delivery.test.ts](<delivery.test.ts>) | 纯交付规则与不确定结果验证 |
| [tests/README.md](<tests/README.md>) | 注入服务的交付和后提交边界验证 |

持久化见 [AnalyticsRepo](../repository/README.md)，发送见 [adapters](../adapters/README.md)，事件语义见 [catalog](../catalog/README.md)。
