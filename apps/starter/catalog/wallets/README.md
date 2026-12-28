# 积分钱包定义

声明 workspace 积分单位和消费顺序。由 [packages](../packages/README.md) 的积分授予及 [meters](../meters/README.md) 的扣减引用，Billing registry 统一解析固定版本。

| 路径 | 职责 |
| --- | --- |
| [credits/](credits/README.md) | 通用 credit 单位与最早到期优先的消费顺序 |

余额、积分批次与账本行为由 [Billing](../../../../packages/saas-server/src/modules/billing/README.md) 拥有；定义结构和发布约束见 [catalog 指南](../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
