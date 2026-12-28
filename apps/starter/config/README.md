---
scope: starter-product-configuration
status: active
owner: starter
related: [AGENTS.md, ../../../packages/saas-server/src/modules/configuration/policy/README.md]
last_updated: 2026-11-07
---

# 应用配置

这里是 starter 的产品输入与运行时适配；通用规则已有唯一的 [SaaS 配置实现](../../../packages/saas-server/src/modules/configuration/policy/README.md)。其他应用复用共享实现，声明自己的身份、语言、能力和资源，不复制 starter。

| 来源 | 内容与消费边界 |
| --- | --- |
| [constants.ts](constants.ts) | 品牌、生产地址、key 前缀、产品路由和 source choices；通用协议/限制 re-export 自 [shared policy](../../../packages/saas-server/src/contracts/policy.ts) |
| [constants/](constants/README.md) | 套餐/加购、工作区选择、连接示例、品牌资源与公开路由声明 |
| [contracts.ts](contracts.ts)、[features/contracts.ts](features/contracts.ts) | re-export [canonical DTOs](../../../packages/saas-server/src/contracts/configuration.ts)，可在浏览器按类型使用 |
| [definitions.ts](definitions.ts)、[resolve.ts](resolve.ts)、[analytics.ts](analytics.ts)、[public.ts](public.ts)、[features/selector.ts](features/selector.ts) | re-export 通用元数据、解析、公开投影和纯功能选择；不读取产品或环境全局 |
| [source.ts](source.ts)、[server.ts](server.ts) | 只读取 allowlist 中的 Worker/build/process 标量，并在一次 React 请求内复用读取 |
| [features/](features/README.md)、[flags.ts](flags.ts)、[auth-providers.ts](auth-providers.ts) | 主库覆盖值和部署就绪状态合成实际准入；公开投影消费同一个 snapshot |
| [site.ts](site.ts)、[auth-origins.ts](auth-origins.ts) | 显式环境与 manifest 端口；开发默认 host origin 来自 `package.json#xsaas.ports.host` |
| [i18n/](i18n/README.md) | 产品语言/描述符与实际 Provider 供给；[共享 i18n](../../../packages/i18n/README.md)执行语言策略 |
| [cms-collections.ts](cms-collections.ts)、[content-sources.ts](content-sources.ts)、[cms.ts](cms.ts)、[seo.ts](seo.ts)、[public-site.ts](public-site.ts) | 集合/来源、构建能力、索引与页面选择 |
| [tests/](tests/README.md) | 来源优先级、secret 排除、公开投影、就绪语义与开发 origin 约束 |

`projectPublicConfig({config, features})` 一次构造明确的浏览器 DTO，Provider 选择与可用状态使用同一份有效功能状态；私有凭据、操作者和修订信息不进入返回值。`isBillingEnabled()` 保持服务配置就绪含义，`isBillingCheckoutEnabled()` 再考虑实时新购开关。D1 失败会传播，不能悄悄恢复部署默认值。

认证的受信 origin 始终包含配置的站点 origin。仅在开发环境且站点 hostname 为 loopback 时，才加入同一 hostname 的 manifest host/client/admin 端口；不读取请求 Origin/Host，不使用 wildcard，也不改 passkey rpID。独立 SPA 通过开发代理保留自己的浏览器 origin。

其他应用的最小适配包括自己的 `constants.ts`、locale config/scopes、能力选择和标量 source；其 `contracts`、`definitions`、`resolve`、`public`、feature selector 直接转出共享源。使用标准运行时 preset 时，再组合本应用的请求缓存、主库 override 读取和公开配置入口。环境覆盖是显式输入；共享实现不寻找 starter 或根应用。

部署操作与输入语义见[配置说明](../../../docs/configuration.md)及[配置内部契约](../../../docs/configuration-internals.md)。
