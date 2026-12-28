# 邮件会话详情

按会话 ID 和 cursor 展示有界消息列表、内容状态、附件与回复入口。

[收件箱表格](<../inbox-table.tsx>) 进入此页；服务端调用邮件服务的 getEmailConversation，MailMessage 按消息状态显示下载和回复操作，并保留安全返回路径。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 会话分页读取、返回范围与消息组合 |
| [mail-message.tsx](<mail-message.tsx>) | 单条消息、状态、附件、原始邮件和回复入口 |
| [content/](<content/README.md>) | 按消息寻址的私有内容下载路径 |

内容下载授权见 [下载路由](<../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/mail/[conversationId]/content/[messageId]/route.ts>)；会话与保留语义见 [邮件设计](<../../../../../../docs/communications/email.md>)。
