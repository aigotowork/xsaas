# 工作区管理组件

组合个人/共享工作区列表、概要、成员、邀请、凭据与订阅处理界面。

[工作区路由](<../../teams/README.md>) 使用列表和详情组件；服务器关联区由 [工作区管理装配](<../../../../../saas-server/src/composition/teams/administration.ts>) 读取，修改消费生成的 administration/admin-teams Actions。

| 路径 | 职责 |
| --- | --- |
| [teams-table.tsx](<teams-table.tsx>) | 服务端分页列表与 URL 范围 |
| [columns.tsx](<columns.tsx>) | 工作区字段、详情入口和复制列 |
| [teams-bulk-actions.tsx](<teams-bulk-actions.tsx>) | 所选行的复制与 CSV 导出 |
| [teams-bulk-actions.test.ts](<teams-bulk-actions.test.ts>) | CSV 内容及转义回归 |
| [rename-team.tsx](<rename-team.tsx>) | 工作区重命名表单 |
| [team-overview-cards.tsx](<team-overview-cards.tsx>) | 详情概要和工作区属性 |
| [team-sections.tsx](<team-sections.tsx>) | 按工作区加载成员、邀请与密钥关联区 |
| [team-members-table.tsx](<team-members-table.tsx>) | 成员列表和移除操作 |
| [team-invitations.tsx](<team-invitations.tsx>) | 邀请状态、角色和有效性展示 |
| [team-api-keys.tsx](<team-api-keys.tsx>) | 工作区密钥到共享台账的适配 |
| [team-billing-card.tsx](<team-billing-card.tsx>) | 订阅读取与取消入口 |
| [cancel-team-subscription.tsx](<cancel-team-subscription.tsx>) | 订阅取消模式与影响确认 |

个人/共享约束见 [工作区模型](<../../../../../../docs/identity/workspaces.md>)；取消订阅规则由 [管理计费服务](<../../../../../saas-server/src/modules/administration/team-billing-admin/README.md>) 拥有。

## Billing scenarios

[Team billing cancellation](<team-billing.stories.tsx>) renders the actual cancellation dialog with synthetic invoice risk, reason errors, recoverable refusal, focus return and a pending command that cannot submit twice. The complete success journey waits for native dialog closure; a separate pending checkpoint leaves the typed effect unresolved for the native axe gate and releases it in registered cleanup. Both share the same exact request and disabled-control assertions. The [typed Action substitute](<team-billing.actions.preview.ts>) replaces only the generated admin-teams Action in Storybook.

[Team billing card](<team-billing-card.stories.tsx>) resolves the real async TeamBillingCard through its [typed risk-reader substitute](<team-billing-card.preview.ts>). It covers the card title/description, member and invoice risk passed into the actual cancellation dialog, and absence of the entire card when no subscription exists. The exact application-factory substitution keeps production composition unchanged and refuses cancellation. These scenes do not establish live admission, Stripe risk loading, cancellation, refunds or invoice collection.
