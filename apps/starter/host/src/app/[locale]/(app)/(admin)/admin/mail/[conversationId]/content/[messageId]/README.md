# 私有邮件内容下载

为后台邮件阅读器返回消息原文或指定附件的字节流。每次 GET 先检查实时管理员身份，再调用邮件服务打开内容。

响应使用私有且禁止缓存的附件下载头；文件名经过控制字符处理及编码，内容不会作为站点 HTML 执行。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 内容选择、流式下载和服务错误到 HTTP 状态的映射 |
| [route.test.ts](<route.test.ts>) | 下载准入、响应头与失败状态回归 |

服务入口见[邮件装配](<../../../../../../../../../../../../../packages/saas-server/src/composition/communications/email.ts>)；浏览器调用方见[后台邮件功能](<../../../../../../../../../../../../../packages/saas-admin/src/features/mail/README.md>)。
