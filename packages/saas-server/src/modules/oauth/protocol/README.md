# OAuth 协议约定

保存客户端身份、注册元数据边界和 bearer props 解析。

[Worker](../../../../../../apps/starter/host/worker-entrypoint.ts) 与 [OAuth 装配](../../../composition/identity/oauth.ts) 使用 [application 的共同选项](../../../composition/identity/oauth-options.ts)；父级 OAuth 将经过校验的 props 交给显式凭据解析回调。

| 路径 | 职责 |
| --- | --- |
| [client-identity.ts](client-identity.ts) | CIMD/DCR 来源与 loopback 客户端身份判断 |
| [registration-policy.ts](registration-policy.ts) | 供应商校验之后的注册请求体、URI 和元数据上限 |
| [token-rate-limit.ts](token-rate-limit.ts) | 有界解析 token 请求并产生摘要化限流身份 |
| [bearer-props.ts](bearer-props.ts) | 校验 props，分派到实时 API Key 或 OAuth grant principal 读取 |

请求/响应适配见 [edge](../edge/README.md)，业务能力与注入边界见 [OAuth](../README.md)。
