# 邮件编辑与草稿恢复

提供上下文发信表单、收件人预览、提交反馈和浏览器草稿恢复。

[compose 页面](<../compose/screen.tsx>) 传入管理员和目标上下文；表单使用共享 email schema、mail-compose/mail-admin Actions，按管理员与上下文隔离草稿存储键。

| 路径 | 职责 |
| --- | --- |
| [email-composer.tsx](<email-composer.tsx>) | 表单、预览、请求身份、草稿存储及提交结果 |
| [email-draft.ts](<email-draft.ts>) | 恢复原始请求身份和兼容上下文中的未完成输入 |
| [email-draft.test.ts](<email-draft.test.ts>) | 请求键/时间保持、不完整草稿及固定目标约束回归 |
| [email-presentation.test.tsx](<email-presentation.test.tsx>) | 编辑、活动与回执等邮件界面的呈现回归 |

输入合同见 [email schema](<../../../../../saas-server/src/modules/communications/schemas/email.schema.ts>)；提交与投递区分见 [邮件设计](<../../../../../../docs/communications/email.md>)。
