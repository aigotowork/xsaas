# 私有邮件内容下载

处理消息内容 GET；没有 attachment 参数时下载原始邮件，有参数时下载指定附件。

[消息展示](<../../mail-message.tsx>) 生成链接；handler 独立要求管理员，再调用邮件 admin.openEmailContent 获取流，使用私有无缓存与附件下载响应。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<../../../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/mail/[conversationId]/content/[messageId]/route.ts>) | 管理员准入、内容流、下载文件名和错误状态映射 |
| [route.test.ts](<../../../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/mail/[conversationId]/content/[messageId]/route.test.ts>) | 下载授权、响应头、附件及内容失败状态回归 |

内容期限、原始邮件和附件语义见 [邮件设计](<../../../../../../../../docs/communications/email.md>)；服务接口见 [邮件服务](<../../../../../../../saas-server/src/modules/email/README.md>)。
