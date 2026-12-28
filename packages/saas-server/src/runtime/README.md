# 服务端运行时

把原生契约和领域能力接入 HTTP、MCP、请求准入、查询观测与技术工具。[装配层](../composition/README.md) 选择具体服务；这里不成为新的业务规则或产品配置注册中心。

| 目录 | 职责 |
| --- | --- |
| [http](http/README.md) | REST、cookie RPC、原生资源和供应商回调的传输适配 |
| [mcp](mcp/README.md) | 从 OpenAPI 派生工具并转发至同一 API 实例 |
| [operation](operation/README.md) | principal/scope、操作准入、错误协议和 API 文档模型 |
| [policy](policy/README.md) | 缓存词汇、保留节奏和跨技术消费者共享的界限 |
| [storage](storage/README.md) | 基础 schema/关系聚合及原生 Drizzle 查询声明与观测 |
| [utils](utils/README.md) | 有界并发、请求能力、格式化和小型技术工具 |

静态 schema 和惰性传输图可共享；身份、授权、数据库会话与效果回调限于本次 invocation。纯声明与服务实现采用独立入口，避免浏览器或生成器为读取元数据加载 provider。Worker 绑定见 [Cloudflare composition](../../../saas-cloudflare/src/composition/README.md)，框架请求和完成效果见 [Vinext auth](../../../saas-vinext/src/utils/auth.ts) 与 [Actions](../../../saas-vinext/src/actions/README.md)。
