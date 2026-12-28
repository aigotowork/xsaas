# 邮件内容宿主协议

为后台邮件界面保留原始邮件与附件的私有流式下载路径。收件箱、会话阅读、发送和运维界面由后台 SPA 拥有。

| 路径 | 职责 |
| --- | --- |
| [[conversationId]/](<[conversationId]/README.md>) | 会话 URL 下的原生邮件内容入口 |

界面与导航见[后台邮件功能](<../../../../../../../../../../packages/saas-admin/src/features/mail/README.md>)；内容读取由[邮件服务装配](<../../../../../../../../../../packages/saas-server/src/composition/communications/email.ts>)提供。
