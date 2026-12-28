# 团队计费路由

保留按 slug 访问共享或历史工作区计费的 URL。

App Router 页面与 metadata 均通过 `requireTeamAccess` 获取团队；页面调用上层 `WorkspaceBilling`，同一套客户端交互也用于个人计费。

| 路径 | 职责 |
| --- | --- |
| [../../../billing/billing-screen.tsx](../../../billing/billing-screen.tsx) | 解析授权团队并交给共享计费视图 |
| [_components/](_components/README.md) | 套餐、扩展项、支付确认与门户交互 |

继续阅读：[共享工作区计费视图](../../../billing/README.md)；[计费设计](../../../../../../../../docs/billing/README.md)。
