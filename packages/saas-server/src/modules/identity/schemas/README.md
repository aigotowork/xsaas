# 身份与工作区输入

定义账户设置、会话、团队成员和凭据管理输入；原生认证证明集中在 [authentication](authentication/README.md)。表单、操作契约与服务复用这些声明，权限、存储和原生身份生命周期由 Identity/Account 服务负责。

| 文件 | 职责 |
| --- | --- |
| [authentication/](authentication/README.md) | 登录、注册、密码和邮箱证明输入 |
| [settings.schema.ts](settings.schema.ts)、[locale.schema.ts](locale.schema.ts)、[session.schema.ts](session.schema.ts) | 用户资料、界面语言与会话引用 |
| [team.schema.ts](team.schema.ts)、[team-membership.schema.ts](team-membership.schema.ts) | 团队名称、创建、邀请与成员命令 |
| [api-key.schema.ts](api-key.schema.ts)、[oauth.schema.ts](oauth.schema.ts) | 客户密钥、OAuth 授权和管理输入 |
| [admin-api-key.schema.ts](admin-api-key.schema.ts)、[admin-customer-api-key.schema.ts](admin-customer-api-key.schema.ts) | 平台密钥及客户密钥审计/撤销 |
| [admin-identity.schema.ts](admin-identity.schema.ts)、[admin-users.schema.ts](admin-users.schema.ts)、[admin-teams.schema.ts](admin-teams.schema.ts)、[admin-blocked-emails.schema.ts](admin-blocked-emails.schema.ts) | 员工身份、账户、团队与注册拦截输入 |

相邻测试验证对应字段和上限；共享字段从 [fields](../../../contracts/schemas/fields.ts) 复用。返回 HTTP 数据的表达由 [api schemas](../../api/schemas/README.md) 拥有；操作发现与跨域界限见 [共享校验](../../../contracts/schemas/README.md)。
