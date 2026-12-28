# 活动兑换码

发行有界兑换码批次，保存原始签发收据，并将兑换接入 Claims。

[Promotion 装配](../../../composition/promotion/index.ts) 注入存储、Claims、时钟和 ID；管理端负责可信操作者，客户服务负责当前用户身份。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 服务与领域契约出口 |
| [contracts.ts](contracts.ts) | 批次、兑换码、签发收据及服务接口 |
| [ports.ts](ports.ts) | 原始签发、批次读取与 Claims 协作端口 |
| [policy.ts](policy.ts) | 批次限制、重放参数和兑换准入输入 |
| [service.ts](service.ts) | 签发收据重放、生成、预览和兑换编排 |
| [issuance.test.ts](issuance.test.ts) | 并发签发、丢失响应及不可变命令重放 |
| [policy.test.ts](policy.test.ts) | 生成上限、操作者和签发命令边界 |
| [service.test.ts](service.test.ts) | 真实 SQL 的批次回滚、分页及禁用 |

兑换原子资格见 [Claims](../claims/README.md)，活动条款见 [Campaigns](../campaigns/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/codes/README.md)；应用选择会话后注入，领域不读取 DB/binding。
