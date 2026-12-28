# 认证页面组

提供登录、注册、邮件验证、密码恢复和团队邀请的本地化页面。

原生页面及其准入、文档和服务端认证测试由主机保留；这里提供纯 React 表单。应用根供应翻译、验证、导航及公开配置，表单调用同一原生契约生成的 HTTP 操作，身份规则由认证领域拥有。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<../../../../../apps/starter/host/src/app/[locale]/(auth)/layout.tsx>) | 组装认证页面外壳及消息边界 |
| [_components/](<_components/README.md>) | 状态卡、SSO 与表单分隔展示 |
| [sign-in/](<sign-in/README.md>) | 密码、SSO 和 Passkey 登录 |
| [sign-up/](<sign-up/README.md>) | 注册并转入邮件验证 |
| [forgot-password/](<forgot-password/README.md>) | 发送密码重置邮件 |
| [reset-password/](<reset-password/README.md>) | 使用令牌提交新密码 |
| [verify-email/](<verify-email/README.md>) | 兑换验证令牌或重发验证邮件 |
| [team-invite/](<team-invite/README.md>) | 登录后接受团队邀请 |
| [send-verification.action.test.ts](<../../../../../apps/starter/host/src/app/[locale]/(auth)/send-verification.action.test.ts>) | 验证匿名重发、验证码及已登录账户定向 |

调整身份行为前读 [认证设计](<../../../../../docs/identity/authentication.md>)；HTTP 与 Action 共用的绑定见 [identity procedure](<../../../../saas-server/src/runtime/http/browser/operations/identity.ts>)。
