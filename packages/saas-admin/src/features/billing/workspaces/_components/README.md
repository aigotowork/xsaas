# 工作区资产与操作组件

由工作区计费目录和详情消费，组织当前权益、余额、历史、资源来源及管理员命令。

路由提供已授权的资产和历史投影；写入通过生成的 admin-billing Actions，输入复用计费管理 schema。

| 路径 | 职责 |
| --- | --- |
| [asset-directory.tsx](<asset-directory.tsx>) | 客户搜索与服务端游标结果。 |
| [current-assets.tsx](<current-assets.tsx>) | 当前有效权益、可用余额及持久/虚拟来源。 |
| [resource-sources.tsx](<resource-sources.tsx>) | 跨资源持久授权来源及精确目标入口。 |
| [history-filters.tsx](<history-filters.tsx>)、[history-table.tsx](<history-table.tsx>) | 历史 URL 条件、原生分页和上下文链接。 |
| [asset-actions.tsx](<asset-actions.tsx>) | 按需展开当前客户的人工操作区域。 |
| [grant-form.tsx](<grant-form.tsx>) | 固定权益包预览与同输入执行。 |
| [adjustment-form.tsx](<adjustment-form.tsx>) | 附原因和幂等身份的积分调整。 |
| [recovery-form.tsx](<recovery-form.tsx>) | 撤销原授权未使用部分的表单。 |
| [command-fields.tsx](<command-fields.tsx>) | 共享原因、请求身份、目标及 UTC 日期字段。 |
| [__tests__/](<__tests__/README.md>) | 多表单共存的标签、请求键和静态渲染回归。 |

输入边界见 [计费管理 schema](<../../../../../../saas-server/src/modules/billing/schemas/billing-admin.schema.ts>)；读取投影见 [资产服务](<../../../../../../saas-server/src/modules/administration/billing/console/assets.ts>)。

## Component scenarios

[Workspace scenarios](<workspace.stories.tsx>) render exact current available/held/consumed balances, resource source/history grain, directory results, deliberate command disclosure, preview-to-execute identical inputs, bounded adjustment refusal and unused-remainder revocation. [Fixtures](<../../_components/scenarios/billing.fixture.ts>) and [typed Action substitutes](<../../_components/scenarios/admin-billing.actions.preview.ts>) preserve native shapes without financial writes. Native safe-action hooks, schemas and synthetic sessionStorage remain active. These previews do not prove D1 authorization, atomicity or real provider behavior.
