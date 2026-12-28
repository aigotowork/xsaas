# 计费管理路由

为平台管理员提供异常调查、商业订单、权益资产和版本目录的页面入口；后台侧栏链接到这些路由。

`layout.tsx` 建立实时管理员边界与计费消息作用域；页面通过 [应用装配](<../../../../saas-server/src/composition/billing/administration.ts>) 调用管理服务，领域规则由 [计费服务](<../../../../saas-server/src/modules/billing/README.md>) 拥有。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<../../app.tsx>) | 管理员准入与本子树的客户端消息。 |
| [screen.tsx](<screen.tsx>) | 异常队列、观察窗口和销售阻断信息。 |
| [_components/](<_components/README.md>) | 外部计费资源入口及商业记录界面。 |
| [_workbench/](<_workbench/README.md>) | 异常、事件审计和人工复核的筛选、表格与提交组件。 |
| [audit/](<audit/README.md>) | 计费过程事件和人工复核审计。 |
| [catalog/](<catalog/README.md>) | 固定版本目录、供应商绑定与草稿准备。 |
| [fulfillments/](<fulfillments/README.md>) | 履约查询及原履约调查。 |
| [operations/](<operations/README.md>) | 用量操作查询与分配、事件、账本证据。 |
| [purchases/](<purchases/README.md>) | 购买记录和付款、履约明细。 |
| [reviews/](<reviews/README.md>) | 原始对象的人工复核详情。 |
| [subscriptions/](<subscriptions/README.md>) | 区分来源的订阅查询。 |
| [workspaces/](<workspaces/README.md>) | 工作区资产、历史与人工调整。 |

理解后台计费语义与人工操作前读 [后台计费设计](<../../../../../docs/billing/administration.md>)。
