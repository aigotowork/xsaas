# 团队订阅命令

承载团队订阅 Checkout、试用设置与完成、套餐/附加项变更、取消、补缴和门户操作。

[Teams 订阅装配](../../../composition/teams/subscriptions.ts) 注入实时授权、TeamRepo、延迟供应商、Billing、折扣和试用能力；订阅镜像及生命周期规则由 Billing 拥有。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 命令工厂与原生契约导出 |
| [contracts.ts](contracts.ts) | 团队订阅命令、结果与供应商/Billing/Checkout/授权必需协作者 |
| [service.ts](service.ts) | 各订阅命令的授权、原始收据恢复和支付顺序 |
| [tests/README.md](tests/README.md) | 注入边界、功能开关和订阅行为测试 |

试用恢复进入 [trials](../trials/README.md)，供应商镜像进入 [Billing subscriptions](../../billing/subscriptions/README.md)。
