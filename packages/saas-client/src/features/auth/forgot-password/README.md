# 密码恢复请求页

承接 `/forgot-password`，让匿名访客或当前账户请求密码重置邮件。

服务器页面提供本地化元数据；客户端表单读取会话邮箱与 Turnstile 开关，通过 `forgotPasswordAction` 提交并显示发送结果。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/forgot-password/page.tsx>) | 框架页面入口与语言 alternates |
| [forgot-password.client.tsx](<forgot-password.client.tsx>) | 邮箱、验证码、提交状态及成功提示 |

输入定义见[forgotPasswordSchema](<../../../../../saas-server/src/modules/identity/schemas/authentication/forgot-password.schema.ts>)；链接落点见[密码重置页](<../reset-password/README.md>)。
