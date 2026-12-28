# 计费控制台读取与导航

将原生计费目录、资产、商业事实和工作台查询转成后台可用的授权读取与 URL 状态。

后台计费 RSC 页面和 Actions 消费这些函数；查询与账本事实来自 Billing，所需权限由父级 ports 注入。

| 路径 | 职责 |
| --- | --- |
| [assets.ts](<assets.ts>)、[assets-navigation.ts](<assets-navigation.ts>) | 客户资产/操作查询及筛选导航 |
| [catalog.ts](<catalog.ts>)、[catalog-contracts.ts](<catalog-contracts.ts>)、[catalog-navigation.ts](<catalog-navigation.ts>) | 固定目录、配置绑定就绪状态、视图和导航 |
| [commerce.ts](<commerce.ts>)、[commerce-presentation.ts](<commerce-presentation.ts>) | 购买、付款、履约、订阅与时间/返回路径 |
| [workbench.ts](<workbench.ts>)、[workbench-query.ts](<workbench-query.ts>) | 异常、审计、人工复核的授权读取与输入解析 |
| [commerce.test.ts](<commerce.test.ts>) | 同目录 *.test.ts 验证准入、查询范围、导航和时间语义 |

共享查询输入见[billing-console schema](../../../billing/schemas/console/README.md)，原生查询见[Billing queries](../../../billing/queries/README.md)。
