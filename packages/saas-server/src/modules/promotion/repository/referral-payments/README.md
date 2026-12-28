# 推荐支付原子持久化

收据 CAS、原供应商 pin、Billing 永久来源关闭和恢复事实。业务选择和恢复编排留在领域。

由 [Promotion 装配](../../../../composition/promotion/README.md) 注入请求/任务会话，领域通过唯一 Repo interface 消费。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 存储意图、输入/结果及并发边界的唯一接口 |
| [client.ts](client.ts) | 查询、行映射、条件写和原子批次 |
| [issuance.ts](issuance.ts) | 领域选定的原奖励闭合映射为 Billing 同批描述符 |
| [recovery-client.ts](recovery-client.ts) | 有界买家选择、attempt 与只读事实加载 |
| [recovery-queries.ts](recovery-queries.ts) | 保留 server-only 边界的原生恢复查询入口 |
| [recovery-read-plan.ts](recovery-read-plan.ts) | D1 与 Node observation 共用的纯 SELECT 描述入口；原始人口、排序和参数只有这一处定义 |

公开工厂和类型从 [Repo 根入口](../index.ts) 导入；业务规则见 [领域模块](../../referral-payments/README.md)。

Node 验收 collector 只从 `recovery-read-plan.ts` 取得 SQL/参数描述，并注入已授权的查询 transport；该入口不加载 D1 adapter、binding 或请求作用域。Repo 根入口及 `recovery-queries.ts` 继续拒绝普通 Node/客户端导入，不能为测试 alias/mock 全局 `server-only`。
