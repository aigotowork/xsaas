# 找回密码页面

提供 `/forgot-password` 的本地化元数据和共享邮件请求表单。密码管理器的标准发现入口也跳转到此流程，实际发送和限流由认证操作处理。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 供应 SEO alternates 并呈现共享表单 |

交互实现见[共享找回密码功能](<../../../../../../../../packages/saas-client/src/features/auth/forgot-password/README.md>)；机器发现入口见[change-password](<../../../.well-known/change-password/README.md>)。
