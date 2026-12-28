# 商业分析生产者

从固定商品目录、原生购买与供应商事实生成商业事件，并恢复已提交但未投影的来源。

[商业分析装配](../../../../composition/analytics/commerce.ts)提供 Billing 读取、Stripe、上下文和时钟；producer 仅产生分析状态。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 工厂、来源适配与能力类型导出 |
| [contracts.ts](<contracts.ts>) | 商业生产者、Stripe 投影和恢复端口 |
| [producer.ts](<producer.ts>) | Checkout/购买/退款/订阅事件与来源关联 |
| [selectors.ts](<selectors.ts>) | 稳定交易键、购买退款及订阅变化选择 |
| [provider-facts.ts](<provider-facts.ts>) | 确认金额、原生商品行和退款发票分配 |
| [stripe-projection.ts](<stripe-projection.ts>) | 由明确注入的 Stripe 操作投影事实 |
| [recovery.ts](<recovery.ts>) | 有界读取、来源游标和隔离恢复 |
| [provider-facts.test.ts](<provider-facts.test.ts>)、[selectors.test.ts](<selectors.test.ts>) | 供应商事实和纯选择规则验证 |
| [tests/README.md](<tests/README.md>) | 恢复配置、来源、归因和游标验证 |

金额规则见[catalog commerce](../../catalog/commerce.ts)，源商业记录由[Billing commerce](../../../billing/commerce/README.md)拥有。
