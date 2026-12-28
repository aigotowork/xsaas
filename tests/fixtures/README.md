# 共享测试夹具

为源码 unit 和跨域集成提供显式依赖、数据及运行时替身。这里是唯一实现；Starter 的[应用入口](../../apps/starter/tests/fixtures/README.md)仅重导出。

| 文件族 | 职责 |
| --- | --- |
| [billing-runtime.ts](billing-runtime.ts)、[billing-service.ts](billing-service.ts)、[billing-ledger.ts](billing-ledger.ts) | 注入本地计费、管理与账本依赖，调用真实服务 |
| [checkout-link-recovery.ts](checkout-link-recovery.ts)、[checkout-operations.ts](checkout-operations.ts) | 原 Checkout 与未知结果的恢复数据 |
| [promotion-campaigns.ts](promotion-campaigns.ts)、[referral-acceptance.ts](referral-acceptance.ts) | 原生 SQL/批次 fixture 与营销/计费组合 |
| [stripe-money.ts](stripe-money.ts) | 受安装版 Stripe 类型约束的 Invoice/Session 数据 |
| [sqlite-d1.ts](sqlite-d1.ts) | Node SQLite 的 D1 形状、真实 SQL/index/batch 支持 |
| [cloudflare-workers.ts](cloudflare-workers.ts)、[api-openapi-document.ts](api-openapi-document.ts) | Node unit 的 Workers 与虚拟 OpenAPI 模块替身 |
| [contract-action-implementation.ts](contract-action-implementation.ts) | 在调用方提供能力下执行原生 Action handler body |
| [starter-migration-history.json](starter-migration-history.json) | 历史 SQL/snapshot 的不可变基线，由[专门回归](../unit/migration-history.test.mjs)消费 |

SQLite 不覆盖 workerd，handler body 不覆盖 transport admission。需要真实绑定时使用[集成环境](../integration/README.md)，层次选择见[测试说明](../../docs/development/testing.md)。不要复制领域规则，也不要把 Starter 特性 fixture 强加给未选该能力的最小应用。
