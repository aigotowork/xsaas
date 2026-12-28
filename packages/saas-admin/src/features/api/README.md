# 内部管理 API 页面

展示当前管理员的内部 REST/MCP 端点、密钥、OAuth 授权及 OpenAPI 文档入口。

[screen.tsx](<screen.tsx>) 在管理员检查后经 identity application 读取凭据与能力状态，再将安全 DTO 和 scope 描述交给 [API 组件](<../_components/api/README.md>)。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 端点、scope 和当前管理员凭据的服务端组合 |
| [layout.tsx](<../../app.tsx>) | 内部 API 页面的客户端消息范围 |

管理面与公共面的隔离见 [API 内部结构](<../../../../../docs/api/internals.md>)；客户密钥查询从 [api-keys](<../api-keys/README.md>) 进入。
