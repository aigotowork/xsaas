# 团队试用与恢复

完成已经发起的试用，并恢复保留的原始尝试，避免不确定结果导致第二次订阅创建。

[试用装配](../../../composition/teams/trials.ts) 注入 Repo、供应商/Billing 和时钟；[订阅命令](../subscriptions/README.md)及维护任务使用同一原生服务。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 原生服务、契约及显式适配器导出 |
| [contracts.ts](contracts.ts) | 试用完成、过期预留处理与必需 Repo/Billing 协作者契约 |
| [model/](model/README.md) | Immutable attempt values and matching policy |
| [service.ts](service.ts) | 原始参数恢复、供应商确认与预留状态推进 |
| [Repo](../repository/README.md) | D1 reservation persistence and recovery |
| [adapters/README.md](adapters/README.md) | Stripe operations and failure classification |
| [tests/README.md](tests/README.md) | 不确定结果和原始尝试恢复测试 |

订阅镜像同步归 [Billing subscriptions](../../billing/subscriptions/README.md)，服务整体边界见 [Teams](../README.md)。
