# SaaS 服务端能力

为选定应用提供原生领域服务、契约和 HTTP/MCP 适配。应用可以直接注入能力调用服务，也可以通过生成的传输入口调用同一过程；产品身份、商业文件、最终契约选择和数据库历史由应用拥有。

| 入口 | 职责 |
| --- | --- |
| [src/](src/README.md) | 领域、装配、契约与运行时的依赖地图 |
| [package.json](package.json) | `@xsaas/saas-server/*` 具名子路径及依赖声明 |
| [tsconfig.json](tsconfig.json) | 本包 TypeScript 配置 |

服务按请求或任务注入身份、存储和外部能力；Worker 可复用惰性传输图，不能保留请求 principal 或 D1 session。纯契约与浏览器类型使用独立叶子入口；部分装配和渲染仍有宿主适配依赖，不能把整个包视为浏览器模块。

框架请求由 [Vinext auth](../saas-vinext/src/utils/auth.ts) 适配，完成效果见 [Actions](../saas-vinext/src/actions/README.md)，资源与 Worker 接入见 [Cloudflare composition](../saas-cloudflare/src/composition/README.md)。选定应用通过 `@xsaas/app/*` 提供构建输入，基础 schema 和单应用历史的关系见 [存储入口](src/runtime/storage/README.md)。架构边界见 [server/data model](../../docs/development/application-composition/server-and-data.md)。
