# OAuth 客户端管理表格

提供注册 OAuth 客户端的查询、分页、认证状态切换与删除确认。

[OAuth 应用页面](<../../oauth-apps/screen.tsx>) 使用此表格；数据和 mutation 通过 [administration Actions](<../../../../../../apps/starter/generated/actions/administration.ts>)，分页复用父目录 hook。

| 路径 | 职责 |
| --- | --- |
| [oauth-apps-table.tsx](<oauth-apps-table.tsx>) | 查询条件、列表请求及认证/删除交互 |
| [columns.tsx](<columns.tsx>) | 注册来源、认证状态、续期信息与操作列 |

查看页面消息边界读 [OAuth 应用入口](<../../oauth-apps/README.md>)；精确注册语义跟随 [OAuth 服务](<../../../../../saas-server/src/modules/oauth/README.md>)。
