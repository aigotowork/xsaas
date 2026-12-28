# 团队订阅命令测试

验证父级订阅命令的支付流程、开关语义和原生依赖边界。

Vitest 通过假供应商和显式 TeamSubscriptionDependencies 驱动服务，复用 [Teams fixture](../../tests/fixture.ts)；不请求真实 Stripe。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 门户返回地址、套餐/附加项、Checkout、试用、补缴、取消及授权优先顺序 |

变更命令先看 [service.ts](../service.ts)与 [contracts.ts](../contracts.ts)；试用保留尝试的恢复测试在 [trials/tests](../../trials/tests/README.md)。
