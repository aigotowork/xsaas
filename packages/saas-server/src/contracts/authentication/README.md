# 账户恢复契约

定义密码恢复、重置与邮箱验证的公开操作契约。

[公开域根](../public/index.ts)统一注册这些操作；[恢复 router](../../runtime/http/routes/authentication/README.md)调用注入的 AccountRecovery。

| 路径 | 职责 |
| --- | --- |
| [forgot-password.ts](<forgot-password.ts>) | 请求密码重置邮件 |
| [reset-password.ts](<reset-password.ts>) | 执行密码重置 |
| [verify-email.ts](<verify-email.ts>) | 验证邮箱证明 |

输入校验复用[共享 schema](../schemas/README.md)，身份装配见[identity](../../composition/identity/README.md)。
