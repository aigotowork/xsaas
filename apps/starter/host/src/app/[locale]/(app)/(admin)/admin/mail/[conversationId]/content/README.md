# 消息内容分发路径

把后台会话下的消息标识交给私有下载 handler；请求可额外指定附件标识。内容权限与存储读取由邮件服务执行。

| 路径 | 职责 |
| --- | --- |
| [[messageId]/](<[messageId]/README.md>) | 原始邮件或附件的流式响应 |

父级关系见[会话路径](<../README.md>)；邮件能力见[服务装配](<../../../../../../../../../../../../packages/saas-server/src/composition/communications/email.ts>)。
