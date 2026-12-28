# 计费控制台查询校验

为后台资产、商业记录和异常工作台共享有界筛选、对象身份、时间和分页输入。

管理计费 console 的 URL parser、读取门面及 browser 操作消费这些 schema；原生 Billing 查询语义从领域契约复用。

| 路径 | 职责 |
| --- | --- |
| [common.ts](<common.ts>) | 工作区 scope、UTC 时间、分页与 query entries |
| [assets.ts](<assets.ts>) | 客户工作区、操作及分配查询 |
| [commerce.ts](<commerce.ts>) | 购买、付款、履约、尝试和订阅对象查询 |
| [workbench.ts](<workbench.ts>) | 异常、审计、复核对象与命令 |

消费与导航见[后台 console](../../../administration/billing/console/README.md)，原生查询见[Billing queries](../../queries/README.md)。
