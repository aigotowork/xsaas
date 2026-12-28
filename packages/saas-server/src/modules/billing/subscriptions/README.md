# 订阅能力

## 模块说明

承载订阅读取、价格、item 选择和 webhook 适配；生命周期政策集中在 `model/`。领域入口见[计费](../../../../../../docs/billing/README.md)。

## 依赖关系

由计费场景与 Stripe 事件处理使用；createBillingSubscriptions 接收 BillingSubscriptionRepo、显式 provider getter 和可信时钟；application 选择数据库会话与 Stripe。生命周期政策与外部调用顺序保留在领域，纯选择器单独验证。

## 目录与文件

| 文件 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 订阅能力、读模型及后提交效果契约 |
| [model.ts](model.ts) | 纯 BillingInterval、TeamPlan、TeamPlanLimits 与 add-on 快照类型，不安装应用商业目录 |
| [service.ts](service.ts) | 显式工厂、客户/订阅生命周期和权威快照协调 |
| [prices.ts](prices.ts)、[prices.test.ts](prices.test.ts) | 价格读取与行为检查 |
| [items.ts](items.ts)、[items.test.ts](items.test.ts) | subscription item 选择与行为检查 |
| [webhook.ts](webhook.ts) | 注入 provider/reconciliation 能力的订阅事件适配 |
| [model/](model/README.md) | 状态转换和取消政策 |

持久化见 [Billing Repo](../repository/README.md)，真实装配及缓存读取见 [application/billing/subscriptions](../../../composition/billing/subscriptions.ts)。

应用当前可售计划与目录规则仍由应用拥有。纯 model 只拥有可跨应用复用的持久化快照词汇（`BillingInterval`、add-on ID 与数量）；应用安装商业目录后，再用自己的枚举收窄新购买输入。未安装 Billing 的 Example 可以保留历史行而无需提供 catalog、价格、权益或 Stripe，也不改变共享表默认值或既有 SQL/snapshot。`model.ts` 与 `model/lifecycle.ts` 分别拥有值形状和生命周期政策。
