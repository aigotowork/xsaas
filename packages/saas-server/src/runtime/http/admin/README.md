# 管理 HTTP API

承载独立的管理 API、OpenAPI 文档门禁和契约 HTTP 挂载。

[admin 域根](../../../contracts/admin/index.ts)驱动路由与文档生成；[管理应用](../../../composition/admin.ts)注入实时管理员校验和领域能力，MCP 复用同一 API。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 构造管理 Hono 应用和能力提供者边界 |
| [operation.ts](<operation.ts>) | 实时管理员/内部 scope 准入及操作追踪 |
| [routes/README.md](<routes/README.md>) | 管理契约的原生实现 |
| [openapi.ts](<openapi.ts>)、[openapi-document.ts](<openapi-document.ts>) | 根据纯元数据构建产品管理文档与独立安全方案，按 CMS 能力过滤标签 |
| [openapi-endpoint.ts](<openapi-endpoint.ts>) | cookie 与 bearer 文档访问门禁 |
| [generated-document.ts](<generated-document.ts>) | 所选应用生成文档的共享读取入口 |
| [promotion-response.ts](<promotion-response.ts>) | 营销资源和兑换码的管理 wire 投影 |
| [cms-capability.test.ts](<cms-capability.test.ts>)、[openapi-endpoint.test.ts](<openapi-endpoint.test.ts>) | CMS 能力开关和管理文档访问验证 |

扩展时读[API 内部设计](../../../../../../docs/api/internals.md)，内部授权范围由[admin-scopes](../../operation/admin-scopes.ts)拥有。

操作标签与安全引用由[纯契约元数据](../../../contracts/openapi-metadata.ts)统一拥有；管理文档保留独立的产品元信息、安全方案和能力过滤，不向公开文档发布内部 scope。

路由挂载由所选应用生成，`index.ts` 从 `@xsaas/app/generated/http/admin-routes.ts` 消费；共享包不保留独立生成副本。生成边界见[HTTP 所有权](../README.md)。

领域能力同样由 canonical descriptor 派生 `AdminContextProviders`，应用组合传入生成的 `adminContextProviders`，不在 API 中维护第二份工厂或 contexts 清单。入口先认证 bearer 并执行 live-admin/scope 准入，再把本次 operation 交给匹配领域的惰性 provider；服务不跨请求保留。Actor 来自已准入 principal 或相应 cookie operation，框架完成效果仍由 Actions 拥有。空 admin 选择不生成业务 provider 叶子；CMS 条件继续控制 native 挂载和文档。源码变化需中央生成与真实 HTTP 回归接收。
