# Checkout 关联恢复测试

验证只凭原始供应商证据恢复既有购买关联，并保持命令重放和竞争收敛。

测试分别调用纯证明规则、注入式供应商读取和原生恢复服务；使用假供应商及本地存储 fixture，不请求真实 Stripe。

| 路径 | 职责 |
| --- | --- |
| [policy.test.ts](policy.test.ts) | 完整商品行、原始发票和所选折扣身份的证明 |
| [provider.test.ts](provider.test.ts) | SDK 只读参数、分页截断与缺失创建字段 |
| [service.test.ts](service.test.ts) | 本地读、离线重放、联合批次回滚和并发赢家 |

规则入口见 [policy.ts](../policy.ts)，命令与存储边界见 [恢复说明](../README.md)。
