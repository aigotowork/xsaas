# 权益定义

声明 workspace 功能、容量和周期配额的语义；具体授予效果由 [packages](../packages/README.md) 引用，操作扣减由 [meters](../meters/README.md) 引用。构建期随 [manifest](../manifest.json) 进入 Billing registry。

| 路径 | 职责 |
| --- | --- |
| [reference.monthly-operations/](reference.monthly-operations/README.md) | 参考操作的周期配额、整数单位和 UTC 自然月边界 |
| [reference.operation-access/](reference.operation-access/README.md) | 参考操作的 workspace 功能开关与 union 组合语义 |
| [workspace.projects/](workspace.projects/README.md) | 项目容量的单位、workspace 作用域与基础额度加增量的组合语义 |
| [workspace.seats/](workspace.seats/README.md) | 席位容量的单位、workspace 作用域与基础额度加增量的组合语义 |

新增种类或组合策略前读 [原生契约](../../../../packages/saas-server/src/modules/billing/catalog/contracts.ts) 与 [catalog 指南](../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
