# 西班牙语事务邮件消息

保存 `Emails.*`；[邮件模板渲染器](../../../../../packages/saas-server/src/modules/email/outbound/templates.tsx)通过 `emailsMessages` 聚合描述符与显式 locale 读取，生成 HTML 和纯文本。模板按收件人语言选择资源，独立于公共 URL 是否启用多语言。

| 路径 | 职责 |
| --- | --- |
| [common.json](common.json) | 事务邮件共享问候、原始链接回退和页脚 |
| [email-verification.json](email-verification.json) | 邮箱验证主题、正文和行动按钮 |
| [password-reset.json](password-reset.json) | 密码重置主题、正文和行动按钮 |
| [team-invitation.json](team-invitation.json) | 团队邀请主题、正文和邀请入口提示 |

模板与发送分工见 [Email](../../../../../packages/saas-server/src/modules/email/README.md)；封禁通知的固定语言例外见 [账户封禁设计](../../../../../docs/identity/suspension-and-blocklist.md)。译文修改看 [翻译审阅](../../../../../docs/i18n/translation-review.md)。
