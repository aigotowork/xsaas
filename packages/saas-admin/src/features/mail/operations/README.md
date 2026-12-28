# 邮件运维入口

展示邮件诊断，并针对一个消息执行现有工作重试或内容删除。

[screen.tsx](<screen.tsx>) 经邮件服务读取诊断，发送回执和邮箱链接携带调查上下文；表单通过生成的 mail-admin Actions 提交，完成后刷新当前页面。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员准入、诊断读取、资源入口和返回范围 |
| [email-work-form.tsx](<email-work-form.tsx>) | 消息 ID 校验、重试类型、删除确认与结果反馈 |

操作边界和投递状态见 [邮件设计](<../../../../../../docs/communications/email.md>)；原生输入见 [邮件 schema](<../../../../../saas-server/src/modules/communications/schemas/email.schema.ts>)。
