# 用户访问处理

呈现封禁影响和历史，收集封禁/解封决定，并保留服务返回的分项处理结果。

[用户详情](<../../../users/[userId]/screen.tsx>) 挂载 UserBanSection；该区读取 identity application 的访问模型，弹窗调用 [administration Actions](<../../../../../../../apps/starter/generated/actions/administration.ts>)。

| 路径 | 职责 |
| --- | --- |
| [user-ban-section.tsx](<user-ban-section.tsx>) | 服务端访问状态、影响预览及历史 |
| [user-access-actions.tsx](<user-access-actions.tsx>) | 封禁与解封入口及保留结果 |
| [ban-user-dialog.tsx](<ban-user-dialog.tsx>) | 封禁决定、订阅选项与提交 |
| [unban-user-dialog.tsx](<unban-user-dialog.tsx>) | 解封决定及未自动恢复项 |
| [ban-decision-fields.tsx](<ban-decision-fields.tsx>) | 决定原因与通知选项字段 |
| [access-feedback.ts](<access-feedback.ts>) | 从处理结果选择成功或警告反馈 |
| [access-feedback.test.ts](<access-feedback.test.ts>) | 通知、订阅清理和重复处理的反馈语义 |

修改影响解释或确认文案前读 [封禁设计](<../../../../../../../docs/identity/suspension-and-blocklist.md>)；输入以 [用户管理 schema](<../../../../../../saas-server/src/modules/identity/schemas/admin-users.schema.ts>) 为准。
