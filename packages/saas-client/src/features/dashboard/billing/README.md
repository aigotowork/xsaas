# 工作区计费页面

解析会话选中的工作区，并复用同一计费视图展示个人或团队的订阅与扩展项。

个人计费留在 `/dashboard/billing`，共享工作区入口保留付款返回查询参数转到团队 URL。`BillingScreen` 读取授权原生快照后调用纯展示组件 `WorkspaceBilling`，交互组件保留在团队计费子树。

| 路径 | 职责 |
| --- | --- |
| [billing-screen.tsx](billing-screen.tsx) | 解析当前工作区并选择个人呈现或团队重定向 |
| [workspace-billing.tsx](workspace-billing.tsx) | 消费授权、订阅和试用资格快照，组合套餐、扩展项与门户 |
| [../../../runtime/product-screens.browser.tsx](../../../runtime/product-screens.browser.tsx) | 核对工作区入口与重定向 |
| [workspace-billing.test.tsx](workspace-billing.test.tsx) | 核对共享快照的权限与呈现 |
| [history/](history/README.md) | 权益、消耗、购买与履约历史 |

继续阅读：[计费交互组件](../teams/[teamSlug]/billing/_components/README.md)；[订阅服务](../../../../../saas-server/src/modules/billing/subscriptions/README.md)；[计费设计](../../../../../../docs/billing/README.md)。
