# 商业记录界面

为购买、订阅和履约页面呈现服务端分页结果、原始证据与上下文操作。

购买详情传入付款及履约结果；全局和工作区履约详情共用 `FulfillmentInvestigation`。读写依赖管理计费服务与生成的 admin-billing Actions。

| 路径 | 职责 |
| --- | --- |
| [collection.tsx](<collection.tsx>) | 按购买、订阅或履约类型组合筛选、结果和覆盖提示。 |
| [record-dialog.tsx](<record-dialog.tsx>) | 在列表上下文中检查购买、订阅与发放的结构化事实，按需进入完整调查。 |
| [common.tsx](<common.tsx>) | 记录状态、目标链接、证据折叠、读取错误和游标导航。 |
| [filters.tsx](<filters.tsx>) | 将作用域与时间条件写入 URL，并重置集合游标。 |
| [purchases-table.tsx](<purchases-table.tsx>)、[subscriptions-table.tsx](<subscriptions-table.tsx>)、[fulfillments-table.tsx](<fulfillments-table.tsx>) | 分别呈现购买、订阅和履约记录。 |
| [purchase-detail.tsx](<purchase-detail.tsx>) | 组合购买条款、独立付款事实、履约和恢复区域。 |
| [fulfillment-investigation.tsx](<fulfillment-investigation.tsx>) | 服务端授权、读取原履约及独立分页的尝试记录。 |
| [fulfillment-detail.tsx](<fulfillment-detail.tsx>) | 呈现履约事实、授权来源与可重试入口。 |
| [retry-form.tsx](<retry-form.tsx>) | 携带原因和稳定请求身份重试原履约。 |
| [checkout-recovery/](<checkout-recovery/README.md>) | 查看、检查和恢复购买的 Checkout 关联。 |

查询粒度和供应商事实边界见 [后台计费设计](<../../../../../../../docs/billing/administration.md>)。

## Component scenarios

[Commerce investigation](<scenarios/commerce.stories.tsx>) renders real collection/detail/table/filter/evidence components with paid-but-undelivered facts, legacy subscriptions, empty/read/input-error states and independently retained cursors. [Recovery commands](<scenarios/recovery.stories.tsx>) exercises reason validation, unknown-reply exact replay and incomplete Checkout inspection that cannot authorize linking.

[Investigation page](scenarios/fulfillment-investigation.stories.tsx) runs the explicit native HTTP loader with actor, locale and cancellation, then renders its real AdminPage and contextual resource reads. The typed browser substitute retains the exact original fulfillment identity, target-scoped attempt cursor, return links, distinct input/read failures and native risk presentation. Server admission is covered by the procedure tests rather than a UI factory spy.
