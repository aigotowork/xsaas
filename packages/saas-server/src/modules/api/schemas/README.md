# HTTP 输入与响应校验

定义公开、管理和私有 HTTP 的 wire 数据结构，与领域输入 schema 组合供原生契约复用。

contracts 声明输入输出，route mapper 按 z.output 投影，oRPC 在传输边界校验；本目录不执行领域 I/O。

| 路径 | 职责 |
| --- | --- |
| [common.schema.ts](<common.schema.ts>) | problem、成功响应、时间和 query 标量 |
| [api-keys.schema.ts](<api-keys.schema.ts>)、[credential.schema.ts](<credential.schema.ts>)、[me.schema.ts](<me.schema.ts>) | 当前凭据、key、账户和会话 |
| [teams.schema.ts](<teams.schema.ts>)、[members.schema.ts](<members.schema.ts>)、[invitations.schema.ts](<invitations.schema.ts>) | 团队、成员、邀请和角色响应 |
| [billing-platform.schema.ts](<billing-platform.schema.ts>) | 计费目标、分页、历史、资产与 Checkout |
| [admin.schema.ts](<admin.schema.ts>) | 管理用户、OAuth、CMS、封禁与系统接口 |
| [promotion.schema.ts](<promotion.schema.ts>)、[promotion-admin.schema.ts](<promotion-admin.schema.ts>)、[promotion-orders.schema.ts](<promotion-orders.schema.ts>) | 客户/管理营销及订单事实响应 |
| [email.schema.ts](<email.schema.ts>)、[feedback.schema.ts](<feedback.schema.ts>)、[notifications.schema.ts](<notifications.schema.ts>) | 后台邮件、反馈、联系和通知 |
| [content.schema.ts](<content.schema.ts>) | 文档搜索响应 |
| [browser-bootstrap.schema.ts](<browser-bootstrap.schema.ts>) | 私有浏览器会话响应 |
| [notifications.schema.test.ts](<notifications.schema.test.ts>) | 通知 wire 输入边界验证 |
| [email.schema.test.ts](email.schema.test.ts) | 原生诊断键和本地/远端状态通过 wire schema，拒绝未知或混用键 |

操作注册见[contracts](../../../contracts/README.md)，响应实现见[API routes](../../../runtime/http/routes/README.md)与[管理 routes](../../../runtime/http/admin/routes/README.md)。
