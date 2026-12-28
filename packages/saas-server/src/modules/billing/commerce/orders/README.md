# 客户购买金额事实投影

以已授权购买及持久支付快照生成预期价格、实际税额、折扣、现金与退款的安全展示。

[Commerce 购买列表](../service.ts) 批量调用运行时读取；纯 selector 保留未记录、不完整或需复核的状态，不用目录售价代替未知实际金额。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 购买页事实、批量读取上限；快照 Repo 契约见 src/repo/billing/contracts.ts |
| [reader.ts](reader.ts) | 有界批量读取与逐购买安全投影 |
| [runtime.ts](runtime.ts) | 调用注入的 Repo 加载对应原始购买的支付快照 |
| [selector.ts](selector.ts) | 比较固定预期与真实货币/折扣证据 |
| [selector.test.ts](selector.test.ts) | 未知金额、实际零值、折扣不匹配和续费隔离 |

支付事实来源见 [facts](../facts/README.md)，客户消费入口见 [Billing history](../../history/README.md)。
