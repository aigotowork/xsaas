# 推荐支付与退款证据

由 Sandbox 推荐浏览器旅程和续费验收共同消费，核对原生财务记录、推荐奖励与 Stripe 退款的同一来源关系。

| 文件 | 职责 |
| --- | --- |
| [evidence.ts](evidence.ts) | 原生证据类型与公共入口；按 run/支付范围读取检查点和恢复进度 |
| [evidence-checkpoint.ts](evidence-checkpoint.ts) | 核验身份、冻结决策、原始付款与桶/账本守恒 |
| [evidence-stages.ts](evidence-stages.ts) | 核验等待、入账、累计退款及重放的历史关系 |
| [evidence-values.ts](evidence-values.ts) | 读取与证明共用的原生值解码、范围和唯一性断言 |
| [evidence.test.ts](evidence.test.ts) 与 [evidence.fixture.ts](evidence.fixture.ts) | 拒绝不完整或篡改的证据；独立构建购买、奖励与退款的合成原生行 |
| [runtime-boundary.test.ts](runtime-boundary.test.ts) | 无 marker mock 地加载真实 Node E2E helper 图，并确认原生 Repo 的 server-only 边界仍拒绝导入 |
| [refunds.ts](refunds.ts) 与 [refunds.test.ts](refunds.test.ts) | 生成持久化退款命令，执行与核对原始测试付款的退款 |

业务选择器复用 Promotion/Billing 实现；这些文件提供验收观察和 provider 操作。浏览器协作入口见 [promotion-sandbox-referral.ts](../../../../../../apps/starter/tests/e2e/promotion-sandbox-referral.ts)，执行边界见[Sandbox 指南](../../../../../../docs/promotion/verification/stripe-sandbox.md)。

`evidence.ts` 从 [公开纯观察入口](../../../../../saas-server/src/modules/promotion/repository/observation/index.ts) 复用既有参数化 read-plan；该入口仅重导出纯查询描述，不加载 server-only Repo 根入口或创建 D1 会话。SQL、scope 与查询参数保持原契约，执行仍由父旅程提供的授权 transport 负责。导入回归保留 Repo 根入口与 recovery-queries 的 server-only 拒绝断言，不启动浏览器、全局 setup 或 provider，不能当作真实凭据/支付验收。
