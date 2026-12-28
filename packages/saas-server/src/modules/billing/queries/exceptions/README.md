# 计费异常查询

从已持久化的购买、支付、履约和用量状态中筛选需要调查或处理的对象。

[管理工作台](../../../administration/billing/console/workbench.ts) 通过 queries 入口调用；纯 selector 同时为工作台解释策略提供依据，正常未来计划与可自动重试状态分别处理。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 异常类别、查询和复核对象类型 |
| [selector.ts](selector.ts) | 异常类别与状态/时间规则的纯选择 |
| [service.ts](service.ts) | 按规则构造有界 D1 异常集合 |
| [selector.test.ts](selector.test.ts) | 未来计划、支付人群和终态用量的分类边界 |

复核记录进入 [reviews](../reviews/README.md)，共享查询限制见 [queries](../README.md)。
