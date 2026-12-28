# 营销共享查询

集中有界 keyset 分页和稳定结账周期身份。

Claims、Codes、Referrals、Rewards 的存储复用分页；Claims 与 Checkout 的预览和条件 INSERT 使用同一计数人群，避免跨能力限额漂移。

| 路径 | 职责 |
| --- | --- |
| [pagination.ts](pagination.ts) | 页大小/游标边界、createdAt+ID 续页编解码 |
| [usage.ts](usage.ts) | 稳定结账周期身份；统计 SQL 由 Repo 拥有 |

数据形状见 [Promotion contracts](../contracts.ts)，具体原子写入见 [Claims](../claims/README.md)和 [Checkout](../discounts/checkout/README.md)。

共同使用量 SQL 见 [Repo queries](../repository/queries/README.md)。
