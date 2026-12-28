# 参考操作月配额

定义参考操作的周期配额、整数单位和 UTC 自然月边界。

由参考操作包和营销配额试用包引用；[计量配方](../../meters/README.md) 以它记录周期消耗。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | period_quota 的单位、周期与组合策略 |

包的具体额度由 [packages](../../packages/README.md) 拥有；结构与不可变发布约束见 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
