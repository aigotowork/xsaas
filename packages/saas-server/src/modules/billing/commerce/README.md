# 购买、支付与供应商接入

保存原始购买及供应商关联，接收可信支付事实并触发固定条款下的履约。购买、支付、交付和可用余额保持不同含义。

[Billing 服务](../service.ts)、[Stripe 装配](../../../composition/billing/stripe.ts)与 Promotion 维护能力消费此入口；应用传入 Repo、目录、绑定、时钟和外部能力。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 购买、支付、事实读取和恢复能力的命名导出 |
| [contracts.ts](contracts.ts) | 供应商 scope、购买、支付事实及 Checkout 协议 |
| [runtime.ts](runtime.ts) | 显式 Repo、目录、时钟和外部能力依赖 |
| [service.ts](service.ts) | 购买收据优先重放、新 Checkout 和购买列表 |
| [stripe.ts](stripe.ts) | Stripe Checkout 适配与已验签事件处理 |
| [payments.ts](payments.ts) | 处理支付事实和恢复已付购买的履约 |
| [bindings.ts](bindings.ts) | 验证供应商价格与不可变产品版本绑定 |
| [links.ts](links.ts) | 原始购买、折扣准入和供应商 Session 的联合关联 |
| [purchase.ts](purchase.ts) | 内部纯购买快照到公开购买值的投影 |
| [scope.ts](scope.ts) | 验证 Stripe 账户与模式 |
| [invoice-lineage.ts](invoice-lineage.ts) | 要求原始订阅发票并验证来源关系 |
| [fulfillment-summary.ts](fulfillment-summary.ts) | 从效果事实区分交付、待处理和重试阶段 |
| [facts/README.md](facts/README.md) | 可信货币事实、持久化及历史扫描 |
| [orders/README.md](orders/README.md) | 客户购买页的预期/实际金额投影 |
| [recovery/README.md](recovery/README.md) | 只读供应商检查和原始 Checkout 关联恢复 |
| [bindings.test.ts](bindings.test.ts) | 历史绑定保留和出售就绪性 |
| [fulfillment-summary.test.ts](fulfillment-summary.test.ts) | 交付、计划和处理状态投影 |
| [invoice-lineage.test.ts](invoice-lineage.test.ts) | 原始发票来源约束 |
| [payment-once-renewal.test.ts](payment-once-renewal.test.ts) | 首次权益与续费、退款、重复支付的隔离 |
| `.inbox/` | 管理购买投影的局部反馈记录，不参与业务运行 |

履约执行进入 [Fulfillment](../fulfillment/README.md)；跨层语义见 [Billing](../README.md)。

购买/支付/关联恢复的 SQL、行映射与联合批次在 [Billing Repo](../repository/README.md)；供应商索引表达式由 DB 模块唯一拥有。
