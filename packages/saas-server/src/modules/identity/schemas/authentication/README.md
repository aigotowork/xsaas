# 认证与证明输入

为登录、注册和账户恢复共享独立输入声明，不执行原生认证或发送邮件。密码与验证码可以被多个表单和契约复用，短文件保留各自边界。

| 文件 | 职责 |
| --- | --- |
| [captcha.schema.ts](captcha.schema.ts) | 验证码 token 输入 |
| [password.schema.ts](password.schema.ts) | 新密码长度与本地化校验消息 |
| [signin.schema.ts](signin.schema.ts)、[signup.schema.ts](signup.schema.ts) | 登录与注册字段组合 |
| [forgot-password.schema.ts](forgot-password.schema.ts)、[reset-password.schema.ts](reset-password.schema.ts) | 恢复申请、证明和新密码输入 |
| [verify-email.schema.ts](verify-email.schema.ts) | 邮箱验证证明输入 |

[password.schema.test.ts](password.schema.test.ts) 与 [reset-password.schema.test.ts](reset-password.schema.test.ts) 验证原生边界。注册推荐码复用 [Promotion 声明](../../../promotion/schemas/referral.schema.ts)，基础校验复用 [validation](../../../../contracts/validation.ts)。返回 [身份输入](../README.md)。
