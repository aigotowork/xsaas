# 客户营销能力

为当前账户聚合奖励、新人礼、签到、兑换和脱敏推荐信息，并提供客户操作。

[Customer 装配](../../../composition/promotion/customer.ts) 注入实时 access 及各原生 Promotion 能力；公共操作消费此接口，cookie 读取缓存由应用层选择。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 客户服务、访问适配及原生契约出口 |
| [contracts.ts](contracts.ts) | 客户可见的奖励、收据、推荐和概览协议 |
| [ports.ts](ports.ts) | 账户访问和底层领域能力依赖 |
| [actor.ts](actor.ts) | 受众、实时验证/封禁和永久个人所有权检查 |
| [projections.ts](projections.ts) | 剔除内部来源、provider 及归因身份的安全投影 |
| [service.ts](service.ts) | 每次解析当前 actor 后聚合查询和执行客户命令 |
| [actor.test.ts](actor.test.ts) | 实时权限、账户状态与个人所有权边界 |
| [projections.test.ts](projections.test.ts) | 隐私字段和内部失败信息隔离 |
| [service.test.ts](service.test.ts) | 独立分页、实时 bearer 重验和本地历史可用性 |

各原生能力和领域边界从 [Promotion](../README.md)进入，客户操作输入归 [promotion-customer schema](../schemas/promotion-customer.ts)。

实时账户/个人工作区/membership 的单次事实投影由 [Customer Repo](../repository/customer/README.md) 提供，授权规则由本模块执行。
