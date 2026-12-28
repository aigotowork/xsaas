# 结账折扣测试

验证固定报价准入、原始收据重放、供应商关联和 native/legacy Checkout 行为。

Vitest 使用纯 fixture、SQLite D1 和假供应商/SDK 序列化；它们保留原始请求身份，不访问真实 Stripe。

| 路径 | 职责 |
| --- | --- |
| [test-fixtures.ts](test-fixtures.ts) | 报价上下文、活动 offer 及共享资源限制数据 |
| [policy.test.ts](policy.test.ts) | 优先级、精确版本、数量/价格和买家资格 |
| [service.test.ts](service.test.ts) | 预览/准入共用选择器与不可变收据 |
| [store.test.ts](store.test.ts) | 生产 SQL 的限额竞争、暂停和资源禁用条件 |
| [native.test.ts](native.test.ts) | Billing native 注入、开关和原始购买重放 |
| [legacy.test.ts](legacy.test.ts) | 旧订阅供应商参数、稳定 key 和不确定旧写入 |
| [link-recovery.test.ts](link-recovery.test.ts) | 已有 Session、作用域冲突及丢失关联恢复 |

原生能力见 [checkout](../README.md)，供应商原始购买恢复见 [Commerce recovery](../../../../billing/commerce/recovery/README.md)。
