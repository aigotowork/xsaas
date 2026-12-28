---
scope: reusable-configuration-policy
status: active
owner: saas-server-configuration
related: [AGENTS.md, ../../../contracts/configuration.ts, ../../../contracts/policy.ts]
last_updated: 2026-11-07
---

# 共享配置策略

把部署标量变成有类型的配置、就绪结果和安全投影。这里没有产品身份、当前应用选择或环境读取；starter 与 example 都由各自适配器传入事实。

| 原生入口 | 契约 |
| --- | --- |
| [definitions.ts](definitions.ts) | `CONFIG_VARIABLE_DEFINITIONS`、`getConfigDefinitions({priceKeys?})`；同一元数据供 setup、解析和环境示例生成使用 |
| [resolve.ts](resolve.ts) | `resolveConfig({environment})`、`resolveConfigDiagnostics({environment})`；保持当前 provider/default/switch 语义，诊断不含输入值 |
| [analytics.ts](analytics.ts) | `isAnalyticsMeasurementId`、`isAnalyticsPropertyId`；流 ID 与报表 Property ID 分开 |
| [public.ts](public.ts) | `projectPublicConfig({config, features?})`、`selectAuthProviders`、`projectAnalyticsSummary`；浏览器字段显式列举 |
| [features.ts](features.ts) | `selectRuntimeFeatures({config, overrides})`；覆盖意图、就绪条件和测试模式只计算一次 |
| [site-origin.ts](site-origin.ts) | `parseSiteUrl`、`resolveSiteUrl` 与 `selectTrustedAuthOrigins`；所有产品/environment 输入显式提供 |

数据契约在 [contracts/configuration.ts](../../../contracts/configuration.ts)，通用协议与资源上限在 [contracts/policy.ts](../../../contracts/policy.ts)。`createApplicationConstants` 只根据显式身份派生域名、扫描前缀与 discovery 关系，不包含品牌默认值。

`contracts/policy.ts` 的 `isLocalHostname` 统一识别精确 loopback 与 `.localhost` 子域（含规范化的末尾点）。本地邮件模拟、开发 origin 的同主机端口、SEO transport 与部署拒绝共用这个判断；公网近似域名不会进入本地模式，生产 origin 仍只信任选定 site。

产品 source adapter 决定 Worker/build/process 优先级和构建能力值；服务端请求/主库读取、缓存和运营审计属于适配/服务层。共享 resolver 不读环境，不访问数据库，不调用第三方。已有 app-local 导入保留为薄 re-export，所有消费者最终使用这同一份实现。

[应用配置测试](../../../../../../apps/starter/config/tests/README.md)覆盖这些原生实现；[feature selector tests](../../../../../../apps/starter/config/features/selector.test.ts)保留实际开关与就绪场景。新隔离/origin 覆盖在 [shared-policy.test.ts](../../../../../../apps/starter/config/tests/shared-policy.test.ts)和 [auth-origins.test.ts](../../../../../../apps/starter/config/tests/auth-origins.test.ts)。源码交接不等于测试通过。
