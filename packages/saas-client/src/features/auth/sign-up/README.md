# 注册页

提供 `/sign-up` 的邮箱注册与配置化 SSO 入口。

服务端清理返回地址并处理已有会话；客户端通过 `signUpAction` 注册，按开关携带验证码，成功后进入邮件验证页面。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-up/page.tsx>) | 页面元数据与认证跳转边界 |
| [sign-up.client.tsx](<sign-up.client.tsx>) | 注册字段、协议入口、SSO 与提交反馈 |
| [sign-up.actions.test.ts](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-up/sign-up.actions.test.ts>) | 覆盖原生注册输入、阻止名单与重复账户错误 |
| [opengraph-image.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-up/opengraph-image.tsx>) | 注册页分享图片 |

字段约束见[注册 schema](<../../../../../saas-server/src/modules/identity/schemas/authentication/signup.schema.ts>)；后续步骤见[邮件验证页](<../verify-email/README.md>)。
