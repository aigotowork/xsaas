# 后台列表查询

为后台用户、团队与邮箱拦截列表提供私有查询绑定。

父级[index](../index.ts)合并 router；数据分别来自注入的 UserAdministration、AdminTeamReader 和 BlockedEmailAdministration。

| 路径 | 职责 |
| --- | --- |
| [users.ts](<users.ts>) | 用户列表和管理读取 |
| [teams-list.ts](<teams-list.ts>) | 团队目录及成员预览查询 |
| [blocklist-list.ts](<blocklist-list.ts>) | 邮箱拦截规则列表 |

调整分页和字段前读[administration 契约](../../../../../../contracts/browser/administration.ts)及[团队读取能力](../../../../../../modules/administration/teams/README.md)。
