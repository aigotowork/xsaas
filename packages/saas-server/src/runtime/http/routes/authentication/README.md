# 账户恢复 HTTP 操作

为密码重置、重置邮件请求和邮箱验证提供公开契约实现。

[公开域根](../../../../contracts/public/index.ts)注入 AccountRecovery；恢复规则与证明校验由账户服务拥有。

| 路径 | 职责 |
| --- | --- |
| [authentication.ts](<authentication.ts>) | 执行密码重置 |
| [forgot-password.ts](<forgot-password.ts>) | 发起密码恢复 |
| [verify-email.ts](<verify-email.ts>) | 验证邮箱证明 |
| [authentication-transports.test.ts](<authentication-transports.test.ts>) | 恢复操作跨传输的契约和调用边界验证 |

接口声明见[authentication 契约](../../../../contracts/authentication/README.md)；Better Auth 协议入口由[身份应用](../../../../composition/identity/README.md)装配。
