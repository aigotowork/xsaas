# 注册邮箱限制组件

为邮箱与域名注册限制提供分页列表、添加和删除操作。

[邮箱限制页面](<../../blocked-emails/screen.tsx>) 挂载表格；读取与写入消费生成的 admin-blocked-emails、administration Actions，输入遵循 [共享 schema](<../../../../../saas-server/src/modules/identity/schemas/admin-blocked-emails.schema.ts>)。

| 路径 | 职责 |
| --- | --- |
| [blocked-emails-table.tsx](<blocked-emails-table.tsx>) | 查询条件、服务端列表及分页协调 |
| [columns.tsx](<columns.tsx>) | 限制类型、创建时间和删除列 |
| [add-blocked-email-dialog.tsx](<add-blocked-email-dialog.tsx>) | 添加邮箱或域名限制的表单 |

修改限制语义先看 [封禁与注册限制](<../../../../../../docs/identity/suspension-and-blocklist.md>)；路由入口见 [页面 README](<../../blocked-emails/README.md>)。
