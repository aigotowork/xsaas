# 简体中文认证消息

为认证路由、社交登录控件与邮箱验证弹窗提供 `Client.Auth.*` 文案；安全设置也复用通用认证提示。页面服务端与客户端通过各自翻译入口读取，弹窗由根 provider 提供消息。

| 路径 | 职责 |
| --- | --- |
| [common.json](common.json) | 认证表单字段、社交认证和共享失败提示 |
| [sign-in.json](sign-in.json)、[sign-up.json](sign-up.json) | 登录与注册页面、元数据和表单反馈 |
| [forgot-password.json](forgot-password.json)、[reset-password.json](reset-password.json) | 密码恢复请求和新密码提交 |
| [verify-email.json](verify-email.json)、[email-verification-dialog.json](email-verification-dialog.json) | 验证链接页面及共享邮箱验证弹窗 |
| [team-invite.json](team-invite.json) | 团队邀请接受、账户切换与失败提示 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
