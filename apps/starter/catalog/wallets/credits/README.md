# Credits 钱包

定义 workspace 通用积分的整数单位及最早到期优先的消费顺序。由购买与营销[权益包](../../packages/README.md)授予，并由[参考操作计量器](../../meters/reference.operation-meter/README.md)引用扣减。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | credit_wallet 的单位、作用域和 consumption 策略 |

单笔授予的到期规则由包效果拥有，余额与账本由 [Billing](../../../../../packages/saas-server/src/modules/billing/README.md) 维护。新增钱包版本前读 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
