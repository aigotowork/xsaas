# 工作区项目容量

定义项目容量的单位、workspace 作用域与基础额度加增量的组合语义。

由[套餐权益包](../../packages/README.md) 引用；Billing registry 将包效果解析为项目容量。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | projects 容量单位与组合策略 |

包的具体额度由 [packages](../../packages/README.md) 拥有；结构与不可变发布约束见 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
