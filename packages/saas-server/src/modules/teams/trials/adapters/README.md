# Trial provider adapter

实现 Stripe 操作，保留原始尝试与可判定失败的区别。预留读写由独立 Teams Repo 承担。

[试用装配](../../../../composition/teams/trials.ts) 显式提供 Stripe 和订阅效果；Stripe 适配复用 Billing 的价格及订阅同步能力。

| 路径 | 职责 |
| --- | --- |
| [stripe.ts](stripe.ts) | SetupIntent/订阅操作与原生订阅镜像协调 |
| [failure-classification.ts](failure-classification.ts) | 区分明确 Stripe 失败和支付方式拒绝 |
| [failure-classification.test.ts](failure-classification.test.ts) | Stripe 错误类别及非 Stripe 异常的分类边界 |

供应商契约见 [contracts.ts](../contracts.ts)；持久化契约见 [Trial Repo](../../repository/README.md)，状态编排见 [试用入口](../README.md)。
