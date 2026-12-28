# 共享团队页面

列出当前账号可访问的共享团队与待接受邀请，连接团队创建、成员管理及计费页面。

索引屏幕在会话准入后并行读取团队与待处理邀请，按规范工作区策略显示创建入口；邀请列表消费真实 HTTP 投影并通过原生操作接受邀请。邀请读取失败保留团队列表与局部重试，创建关闭时跳过邀请读取。个人工作区入口由 dashboard 拥有。

详情入口先从真实会话匹配共享团队 slug，再读取原生管理视图。同文件内的摘要、成员表和邀请表分别消费该视图的原有字段；展示权限仍由当前团队权限及服务端 `canRevokeInvitations` 决定，所有操作继续接受服务端检查。

| 路径 | 职责 |
| --- | --- |
| [teams-screen.tsx](teams-screen.tsx) | 读取共享团队列表并处理模式和登录边界 |
| [team-screen.tsx](team-screen.tsx) | slug 准入、管理视图读取与私有摘要/成员/邀请表组合 |
| [../../../runtime/product-screens.browser.tsx](../../../runtime/product-screens.browser.tsx) | 核对准入、独立读取、权威成员关系完成前的导航等待、原生日期/角色/权限与失败隔离 |
| [pending-invitations.tsx](pending-invitations.tsx) | 展示与接受当前账号的待处理邀请 |
| [[teamSlug]/]([teamSlug]/README.md) | 按 slug 进入团队详情和计费 |
| [create/](create/README.md) | 共享团队创建页面 |

继续阅读：[团队服务](../../../../../saas-server/src/modules/teams/README.md)；[工作区模式](../../../../../../docs/identity/workspaces.md)。
