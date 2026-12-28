# 可信支付事实

把供应商发票、Checkout 和现金证据规范化为可持久化、可合并的可信支付快照。

由 [Commerce 事件处理](../stripe.ts) 写入；[Promotion 维护装配](../../../../composition/promotion/maintenance.ts) 消费历史扫描及只读事实能力。未知金额与不完整历史保留为显式限制。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 支付快照、证据、覆盖进度及只读接口 |
| [normalize.ts](normalize.ts) | 原始付款身份、发票和 Checkout 货币事实规范化 |
| [summary.ts](summary.ts) | 快照合并、结清与累计退款选择 |
| [reader.ts](reader.ts) | 通过 Billing Repo 提供的可信支付事实能力 |
| [stripe-reader.ts](stripe-reader.ts) | 读取 Stripe 对象并写入可信货币快照 |
| [history.ts](history.ts) | 按买家和供应商范围有界扫描并记录覆盖进度 |
| [provider.ts](provider.ts) | 供应商证据读取的服务端出口 |
| [provider/README.md](provider/README.md) | 分页、实收现金、退款和争议证据读取 |
| [normalize.test.ts](normalize.test.ts) | 货币事实规范化测试 |
| [provider.test.ts](provider.test.ts) | 供应商参数和有界证据测试 |
| [history.test.ts](history.test.ts) | 持久买家历史扫描测试 |

购买页的安全金额展示见 [orders](../orders/README.md)，返利对证据的消费见 [referral-payments](../../../promotion/referral-payments/README.md)。
