# Workers 原生集成场景

根[集成配置](../../vitest.integration.config.ts)通过 Cloudflare Vitest 插件提供本地 workerd、D1、KV、R2 与 Queue；测试组合真实服务与必要的外部传输替身。

| 路径/文件族 | 职责 |
| --- | --- |
| [apply-d1-migrations.ts](apply-d1-migrations.ts) | 把配置读取的嵌套迁移应用到测试 D1 |
| [application-resources.test.ts](application-resources.test.ts)、[browser-cookie-rpc.test.ts](browser-cookie-rpc.test.ts) | 所选资源的真实迁移/TTL KV 共存、cookie RPC 原生会话/员工降权/撤销与 provider 前置准入 |
| [helpers/](helpers/README.md) | 原生会话、邮件、营销与失败注入的共享夹具 |
| [api-routes.test.ts](api-routes.test.ts)、`api-*.test.ts`、`admin-api-*.test.ts`、`admin-openapi-*.test.ts`、`admin-surface-*.test.ts`、`mcp-server.test.ts` | REST/管理/MCP 的 policy、凭据和契约发现 |
| [auth-native-lifecycle.test.ts](auth-native-lifecycle.test.ts)、`auth-*.test.ts`、`better-auth.test.ts`、`reset-password.test.ts`、`user-ban.test.ts`、`admin-role-*.test.ts`、`admin-native-identity.test.ts`、`initial-admin-bootstrap.test.ts` | 身份、会话、管理授权与封禁 |
| [billing-state-scenarios.test.ts](billing-state-scenarios.test.ts)、`billing-*.test.ts`、`subscription-*.test.ts`、`trial-reservation-*.test.ts`、`stripe-webhook-route.test.ts` | 计费状态、付款事实、恢复、权益和 webhook |
| [cms-lifecycle.test.ts](cms-lifecycle.test.ts)、`cms-*.test.ts`、`content-source.test.ts` | CMS 持久化、发布、导航、搜索与来源组合 |
| [promotion-commerce-scenarios.test.ts](promotion-commerce-scenarios.test.ts)、`promotion-*.test.ts` | 营销规则、支付、推荐、奖励与撤销 |
| [database-scenarios.test.ts](database-scenarios.test.ts)、`database-*.test.ts`、`governance-*.test.ts`、`admin-system-actions.test.ts`、`admin-teams-listing.test.ts`、`data-cache-registration.test.ts` | 数据工具、治理权限、管理操作与缓存 |
| [team-invitation-lifecycle.test.ts](team-invitation-lifecycle.test.ts)、`team-*.test.ts`、`personal-workspace.test.ts`、`workspace-policy.test.ts` | 团队原子写、邀请与工作区策略 |
| [email-lifecycle.test.ts](email-lifecycle.test.ts)、`email-*.test.ts`、`feedback-flow.test.ts`、`notifications.test.ts`、`feature-overrides.test.ts`、`analytics-delivery.test.ts`、`retention-sweep.test.ts`、`scheduler-service.test.ts`、`worker-edge.test.ts` | 通信、配置、调度与边缘平台能力 |
| [oauth/](oauth/README.md) | OAuth provider 生命周期、注册策略、限流和存储约束 |
| `.inbox/` | 集成场景反馈，不作为测试输入 |

分片计划由 [原生 integration-shards](../../packages/tooling/src/utils/integration-shards.mjs)提供；模拟 Stripe HTTP 的集成测试不等于真实 Stripe Sandbox。启动和环境支持见[测试说明](../../docs/development/testing.md)。

CMS 的原生 service/D1/Queue fixture 使用 `createApplicationHttpCmsService` 明确省去框架路径 completion；这些 fixture 不建立 App Router/Action 请求。该选择仅将 `revalidatePath` 置空，保留原发布、版本、搜索、KV/CDN 失效及 delayed repurge。已有 `next/cache` 替身针对数据缓存 API，不能代替框架路径效果选择。`cms-lifecycle.test.ts` 拒绝误载 Actions CMS 装配，同时保留 search failure 后已提交事实与 retry 不增 revision/history 的反例；框架 native 路径刷新及失败隔离由 Vinext [Actions 工厂回归](../../packages/saas-vinext/src/actions/application-cms.test.ts)拥有。主工厂仍必需 effects，不提供隐式默认。

配置和分片计数共用 `integrationTestFiles({context})`，同时包含共享与所选应用集成文件；根级 `apply-d1-migrations.ts` 会继续为过滤运行准备本地 D1。聚焦运行传入文件或路径过滤即可，例如 `pnpm run test:integration tests/integration/oauth` 选择 OAuth 文件族；带过滤参数时 runner 使用单 Vitest 进程，不启动全量 shard fan-out。

Starter 的默认门控保留完整场景。[Example consumer 配置](../../vitest.application-integration.config.ts)只选择其真实 HTTP/服务消费和共享资源隔离测试，不伪造未选 Starter 特性；同一原生 D1 迁移和 co-bound KV/OAUTH_KV 环境继续使用。`worker-edge.test.ts` 另穿过实际 Worker facade 与生成 RPC mount 验证原生 cookie admission，不以局部 adapter 测试替代最终挂载。
