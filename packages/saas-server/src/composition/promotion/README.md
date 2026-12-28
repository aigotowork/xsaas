# 营销能力装配

为活动、领取、兑换、推荐、签到、奖励和 Checkout 折扣选择数据库、目录及供应商依赖。

客户/后台操作、认证注册、Billing 与 scheduler 消费这些工厂；营销规则和奖励状态留在 lib/promotion。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 活动、领取、兑换、签到、引导与推荐基础工厂 |
| [accounts.ts](<accounts.ts>) | 注册事实与可信推荐候选来源 |
| [referral-candidates.ts](referral-candidates.ts) | HTTP-only cookie 与原 TTL 的摘要 KV 临时候选 |
| [customer.ts](<customer.ts>) | 客户营销服务及请求内概览读取 |
| [administration.ts](<administration.ts>) | 后台营销能力和操作上下文 |
| [administration.test.ts](administration.test.ts) | 已准入 bearer/cookie actor 选择、并发隔离与身份失败前不取得存储 |
| [billing.ts](<billing.ts>) | 奖励向 Billing 履约的能力组合 |
| [assets.ts](<assets.ts>) | 组合 Billing 唯一来源资产 Repo 与资格能力 |
| [discounts.ts](<discounts.ts>) | 折扣资源、供应商上下文及旧价格商品解析 |
| [checkout.ts](checkout.ts) | 显式接收当前数据库、时钟、准入和资源能力；供应用 Billing 与默认折扣入口共用，不反向读取应用选择 |
| [maintenance.ts](<maintenance.ts>) | 推荐付款恢复与营销维护 |

原生领域见[Promotion](../../modules/promotion/README.md)，商业衔接见[Billing 应用](../billing/README.md)。

持久化唯一入口为 [Promotion Repo](../../modules/promotion/repository/README.md)；注册和验证使用 Auth 注入的同一会话。

管理契约与私有 browser 契约共用 `createPromotionAdminOperationContext({ operation })`，从既有 `getOperationActorId` 取得已准入 actor；上下文工厂不再自行重新解析 session。入口与 Promotion service 的实时权限检查继续各自执行，不由 actor 字段代替。
