# 原始 Checkout 关联恢复

检查供应商中的原始 Checkout Session，将可证明的遗失关联恢复到既有购买。

[管理 Checkout 恢复能力](../../../administration/billing/checkout-recovery/README.md) 经授权使用；运行时只注入供应商读取能力，恢复不创建新的 Checkout Session。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 本地状态、供应商观测、检查和恢复结果契约 |
| [policy.ts](policy.ts) | 原始 scope、条款、折扣和发票来源的证明规则 |
| [provider.ts](provider.ts) | Stripe 只读分页和 Session 证据适配 |
| [store.ts](store.ts) | 本地状态判定、命令重放及关联提交的领域编排 |
| [service.ts](service.ts) | 本地读、外部检查及可审计恢复编排 |
| [tests/README.md](tests/README.md) | 证据拒绝、有界只读及竞争恢复测试 |

关联证明看 [links.ts](../links.ts)，修改联合批次原子性看 [Billing Repo](../../repository/README.md)，理解购买事实入口看 [Commerce](../README.md)。
