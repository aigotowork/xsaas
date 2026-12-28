# 会话内容下载路径层

在会话路径下组织按消息 ID 寻址的私有内容下载入口。

[MailMessage](<../mail-message.tsx>) 构造原始邮件和附件下载链接；实际服务读取、权限检查与响应头由下一层 route 拥有，本层只有路径组织职责。

| 路径 | 职责 |
| --- | --- |
| [[messageId]/](<[messageId]/README.md>) | 消息原始内容或指定附件的下载 handler |

更改内容读取行为读 [下载实现](<../../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/mail/[conversationId]/content/[messageId]/route.ts>)；消息展示入口见 [会话详情](<../README.md>)。
