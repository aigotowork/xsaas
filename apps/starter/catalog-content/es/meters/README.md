# 西班牙语用量计费规则说明

保存 `locale=es`、`collection=meters` 的解释资料，说明参考 meter 的功能门槛和扣减方式。

后台目录使用说明作搜索与详情展示；实际用量采集与扣减由 Billing 服务及业务集成负责。

这些 JSON 由[说明注册表](../../../../../packages/saas-server/src/modules/billing/catalog-content/registry.ts)匹配到已发布的固定定义。

| 路径 | 职责 |
| --- | --- |
| [reference.free-meter/](reference.free-meter/README.md) | 仅检查功能门槛、不声明额度或积分扣减的参考计费规则 |
| [reference.operation-meter/](reference.operation-meter/README.md) | 对同一用量同时扣减周期额度与积分的参考计费规则 |
| [reference.quota-only-meter/](reference.quota-only-meter/README.md) | 检查功能门槛后仅扣周期额度的参考计费规则 |

进入资源子目录查看具体修订及规则链接；文案边界见[商业目录说明入口](../../README.md)，切换资源类别见[本语言入口](../README.md)。
