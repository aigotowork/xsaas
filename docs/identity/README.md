# 身份、账户与工作区

> [文档地图](../README.md)

身份为 [计费](../billing/README.md)、[后台](../admin-console/README.md)和 [API](../api/README.md)提供授权边界。配置登录提供方先读 [接入教程](../getting-started/services/README.md)；原生能力与依赖见 [认证服务](../../packages/saas-server/src/modules/identity/auth/README.md)、[团队](../../packages/saas-server/src/modules/teams/README.md)与 [工作区](../../packages/saas-server/src/modules/workspaces/README.md)。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 认证场景 | [认证场景](authentication.md) | 登录、注册、找回、Passkey、OAuth 与验证边界 |
| 个人与团队工作区 | [个人与团队工作区](workspaces.md) | 租户归属、成员关系、工作区模式及生命周期 |
| 停用与注册限制 | [停用与注册限制](suspension-and-blocklist.md) | 账户停用、注册 blocklist 和相关取消路径 |
