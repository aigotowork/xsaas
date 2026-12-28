# 供应商现金证据读取

对注入的 Stripe 客户端执行有界读取，核实实收现金、累计退款和争议身份。

父级 [provider.ts](../provider.ts) 导出这些能力，支付规范化、历史扫描与 Checkout 恢复复用它们；分页截断保留 complete=false，不能推断不存在。

| 路径 | 职责 |
| --- | --- |
| [reads.ts](reads.ts) | 分页及发票/Checkout 的 payment、charge、refund、dispute 证据读取 |

证据形状看 [normalize.ts](../normalize.ts)，完整支付快照看 [facts](../README.md)；相邻行为验证见 [provider.test.ts](../provider.test.ts)。
