# 私有浏览器 HTTP

提供保留原地址的 bootstrap/数据库检查绑定，以及由同一原生 procedure 派生的 cookie RPC。选定应用生成挂载与 provider，SPA 通过纯 HTTP client 消费。

| 路径 | 职责 |
| --- | --- |
| [bootstrap.ts](bootstrap.ts) | 会话读取、活动记录、cookie 标记清理和公开配置 |
| [database-inspector.ts](database-inspector.ts) | 数据库场景、结构探索与读取能力 |
| [workspace-reads.ts](workspace-reads.ts) | 团队管理、账单视图、在售商品与团队 API key 的原生读取绑定 |
| [operation-auth.ts](operation-auth.ts) | 将原生 AuthActions 接到可信操作的可变请求/响应 headers |
| [operations/](operations/README.md) | 可被 cookie RPC 与框架 Actions 共同消费的原生浏览器操作 |
| [database-inspector.test.ts](database-inspector.test.ts)、[public-config.test.ts](public-config.test.ts) | 检查器准入和配置故障边界用例 |

域声明见 [browser 根](../../../contracts/browser/index.ts)；cookie RPC 挂载由 [RPC adapter](../runtime/contracts/browser-rpc-routes.ts)实现，bootstrap/inspector 继续使用 [OpenAPI adapter](../runtime/contracts/contract-routes.ts)。选定应用输出位于 `generated/http`、`generated/composition` 和 `generated/browser`，共享源码通过 `@xsaas/app` 解析。

客户端入口见 [browser-http-client.ts](../../../../../saas-client/src/runtime/browser-http-client.ts)，准入见[浏览器守卫](../runtime/browser-operation.ts)，维护约束见 [HTTP guidance](../AGENTS.md)。
