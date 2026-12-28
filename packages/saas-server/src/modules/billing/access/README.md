# 计费业务接入与用量

将实际资源归属、容量和可信用量采集器接入 Billing，并编排用量预留及结算。

父级 [Billing 服务](../service.ts) 使用本目录；[应用装配](../../../composition/billing/index.ts) 显式提供资源/容量/meter 注册。授权适配器位于 [adapters](../adapters/README.md)。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 资源、容量、用量采集与授权目标契约 |
| [adapters.ts](adapters.ts) | 校验并建立应用注册集合 |
| [authorize.ts](authorize.ts) | 校验资源类型及其真实工作区归属 |
| [usage-policy.ts](usage-policy.ts) | 特性准入、meter 权威来源和固定额度窗口的纯选择 |
| [usage.ts](usage.ts) | 以授权目标和可信执行证据协调 Ledger 用量生命周期 |
| [usage-policy.test.ts](usage-policy.test.ts) | 特性、meter 版本、额度窗口和结算选择测试 |
| [billing-state-usage-policy.test.ts](billing-state-usage-policy.test.ts) | 用量策略状态边界测试 |

改执行收据和预留语义看 [Billing 入口](../README.md)，原子资金变动看 [Ledger](../ledger/README.md)。
