# 内部管理 API 组件

呈现当前管理员自己的内部密钥、OAuth 授权、端点和 OpenAPI 入口。

[内部 API 页面](<../../api/screen.tsx>) 提供端点、scope 描述和安全 DTO；写入通过 [生成的 administration Actions](<../../../../../../apps/starter/generated/actions/administration.ts>)。用户与客户密钥视图也复用 scope 展示。

| 路径 | 职责 |
| --- | --- |
| [admin-api-endpoints.tsx](<admin-api-endpoints.tsx>) | REST/MCP 端点与 OpenAPI 下载卡片 |
| [admin-api-keys-panel.tsx](<admin-api-keys-panel.tsx>) | 管理员密钥列表、创建入口及撤销 |
| [admin-api-keys-panel.test.tsx](<admin-api-keys-panel.test.tsx>) | 内部凭据面板呈现回归 |
| [create-admin-api-key-dialog.tsx](<create-admin-api-key-dialog.tsx>) | 内部 scope 选择与创建后密钥展示 |
| [admin-credential-scopes.tsx](<admin-credential-scopes.tsx>) | 凭据 scope 与工作区范围说明 |
| [admin-oauth-grants-card.tsx](<admin-oauth-grants-card.tsx>) | 当前管理员的内部 OAuth 授权及撤销 |

管理与公共 API 的分界见 [API 内部结构](<../../../../../../docs/api/internals.md>)；客户密钥操作见 [客户密钥工作台](<../../api-keys/README.md>)。
