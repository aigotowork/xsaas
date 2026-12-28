# 统一契约、SDK 与 CLI 的实现设计

> [文档地图](../README.md) · [领域入口](README.md)

整体迁移的原则、试点限制、并行协作方法和检查建议统一见[迁移指引](../development/contract-driven-migration.md)。
本文保留具体选型与实现设计；全量 Action 源码迁移状态见[实施任务](../../.controller/api-contracts/rollout.md)，必要生成不代替统一运行时验收。

当前实现采用 **Zod 4.6.7 + oRPC 1.16.1**。一套业务 schema 和操作契约约束服务端实现，
并派生 OpenAPI、文档、MCP 工具、SDK 和 CLI。现有 27 个公共操作及 44 个管理操作已迁移；
全仓验收状态与日志记录在 [实施任务](../../.controller/api-contracts/task.md)。

## 契约、实现与通信层

数据 schema 定义字段及约束；操作契约再声明输入位置、输出、method、path、operationId、
scope、audience、描述及成功状态。业务处理器通过 `implement(contract).router(...)` 绑定现有服务。
这个检查要求声明的每个操作都有实现，并校验处理器的输入和返回类型。

OpenAPI 是 HTTP API 的描述规范，MCP 则包括工具发现、调用和结果表达，也可以运行在 HTTP 上。
它们共享操作语义与业务实现，仍各自保留参数及错误适配。

```mermaid
flowchart TD
    S[唯一业务 Zod schemas] --> C[oRPC 操作契约]
    C --> I[implement 绑定业务处理器]
    C --> O[构建时生成 OpenAPI]
    O --> D[服务端渲染 API 文档]
    O --> M[MCP 工具描述]
    O --> SDK[Hey API 生成 fetch SDK]
    O --> CMD[操作元数据生成 CLI 命令]
    SDK --> CLI[产品 CLI]
    CMD --> CLI
```

```mermaid
flowchart LR
    CLI[CLI] --> SDK[生成的 SDK]
    SDK --> HTTP[HTTP 请求]
    Agent[Agent] --> MCP[MCP 参数适配]
    MCP --> H[进程内调用注入的 API 实例]
    HTTP --> A[Hono 认证与限流]
    H --> A
    A --> P[契约策略守卫]
    P --> V[oRPC 输入校验]
    V --> F[同一业务处理器]
    F --> S[现有领域服务]
```

MCP 继续在 `runWithPrincipal` 内调用 API app，无自身网络请求。它因此保留同一套 scope、
team audience、限流、tracing 和 problem+json 行为。以后直接调用 procedure 时，必须一并迁移
这些行为；调用裸业务函数不能替代完整执行链。

密码重置同时演示 Server Action 适配：`packages/saas-server/src/runtime/http/routes/authentication/authentication.ts` 只绑定一次业务实现；
`packages/saas-vinext/src/actions/contract-action.ts` 从已绑定 procedure 派生 next-safe-action。原生 oRPC middleware
复用 `packages/saas-server/src/runtime/operation/operation.ts` 的调用上下文；HTTP 和 Action 先做入口检查，中间件复用该检查的
Promise，避免重复限流。契约声明认证方式与限流桶。表单确认字段仍归表单所有。
领域能力通过 procedure 的原生 initial context 注入：HTTP 在准入后调用传入的领域 provider；
Action 的必传 `createContext({ operation })` 返回同一 operation 和所需能力。适配器保留原生
initial/current context 以及独立的 raw/parsed 输入输出类型，把原始 `clientInput` 交给 procedure。
public/admin operation 的 `serverAction: false | 分组名` 决定是否生成 Action。三个 public/admin/browser 组合根各绑定一次契约和实现；
前两者派生 HTTP 与独立文档，browser 派生私有 Action 和显式选择的 cookie HTTP。私有 HTTP 的纯 `contractSource` 派生原生浏览器 client，
生成入口和按域挂载沿用同一声明；这些操作不进入 public/admin 文档、SDK、CLI 或 MCP。
同一域的 `contextProviders` 记录应用 provider 的静态模块/工厂引用；生成的应用组合代码选择实现，
HTTP 代码只消费必传的 provider 类型，不反向导入 application。生成 Action 在每次调用内创建能力。
各根派生原生 contract 和相应 router；管理 HTTP 保留部署开关和按请求注入能力，不维护第二份 Action 清单或手写域挂载。`pnpm generate:actions` 自动生成
`apps/starter/generated/actions/` 中的静态 async 导出，页面不再维护单独的 Action 文件。公共适配支持显式 session、实时 cookie-admin、原生 required context、声明式 `contextProviders`/`createContext` 和浏览器 `onSuccess`；私有浏览器输出可用原生 `type<T>()`，只提供类型保证，不执行运行时输出校验。
`/reset-password/server?token=...` 演示无 `"use client"` 的 React 页面：原生表单提交到内联
Server Action，复用同一个生成的操作，提交后通过重定向重新渲染。组件仍使用 JSX，只有表单
交互不依赖浏览器侧 React hooks。现有客户端表单与这个示例都使用真实 token，成功后 token 会被消费。

交互页面通过 `packages/saas-client/src/hooks/use-app-action.ts` 统一默认错误提示、可选的加载/成功提示和加载 toast
清理。调用处传 `feedback` 文案，额外的 `onSuccess` / `onError` 等回调在公共处理后叠加执行；
表单重置、路由跳转等仍属于页面。行内错误可设 `feedback.error: false`，后台查询和独立的
Ant Design 提示继续使用原生 hook。这是浏览器端的展示策略，不放进服务端操作管线。
所有 `/api/*` 由 Worker 交给 `packages/saas-server/src/runtime/http/gateway.ts`，公开与 bearer 操作可以共存于 `/api/v1`；
路径不决定认证。当前实现和限制见 [API internals](internals.md)。

## 代码边界

| 责任 | 实现位置 |
| --- | --- |
| 唯一手写的业务 schema、表单与服务校验 | `src/schemas/`、`packages/saas-server/src/contracts/validation.ts` |
| 纯公共 / 管理 / 私有浏览器契约与独立组合根 | `packages/saas-server/src/contracts/public/`、`packages/saas-server/src/contracts/admin/`、`packages/saas-server/src/contracts/browser/` |
| 契约构建辅助与类型化 scope / audience | `packages/saas-server/src/contracts/public-operation.ts`、`packages/saas-server/src/contracts/admin-operation.ts` |
| 实现绑定 | `packages/saas-server/src/runtime/http/routes/`、`packages/saas-server/src/runtime/http/admin/routes/`、`packages/saas-vinext/src/actions/operations/` |
| 领域接口、实现和外部依赖 port | `src/lib/<domain>/` |
| 具体 adapter 选择、生命周期与入口组装 | `src/application/` |
| Hono 策略与原生 OpenAPIHandler 的挂载 | `packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.ts` |
| 原生校验错误到稳定 problem+json 的映射 | `packages/saas-server/src/runtime/http/runtime/contracts/contract-errors.ts` |
| 原有认证、限流、策略、错误与领域规则 | `packages/saas-server/src/runtime/http/middleware/`、`packages/saas-server/src/runtime/http/runtime/operation.ts`、`src/lib/**` |
| oRPC OpenAPI 构建入口 | `packages/saas-server/src/contracts/openapi.ts`、`packages/tooling/src/codegen/generate-openapi.mjs` |
| MCP 派生和执行 | `packages/saas-server/src/runtime/mcp/derive-tools.ts`、`packages/saas-server/src/runtime/mcp/derived-server.ts` |
| 独立 SDK / CLI 与生成工具 | `packages/`、`packages/tooling/src/codegen/generate-api-clients.mjs` |

契约不导入 handler 或领域服务。构建入口从纯契约生成 `{public, admin}` 文档，运行时服务预构建字节。
开发 watcher 包含契约依赖；转换器不进入请求的启动路径。

公共和管理入口保留独立的 scope 类型、路由、契约组合根、文档和消费者包。管理包 `private: true`；
公共产物检查不含管理 path / scope。CMS 关闭时，对应管理契约和路由同时消失。

输入可使用详细结构 `{params, query, body}`，也可使用 `compact` 业务对象（密码重置示例），业务 handler 收到 Zod 的输出类型。Hono 先检查策略，
再解析 body 和校验输入，避免向无权调用的凭证暴露 schema。成功输入只做一次转换；失败时为了保留
`required` / `invalid_type` 的稳定区分，用 `reportInput: true` 重新取得 issue，输出只包含位置、
JSON Pointer、机器码和约束参数。拒绝值及翻译消息不进入 problem 文档。

oRPC 同时执行输出校验。失败返回现有通用 500，日志不保留包含完整输出的 ValidationError cause，
以免把刚签发的凭证记录下来。DTO mapper 的静态类型仍由响应 schema 推导。

operationId、path、scope、成功状态和错误码都是兼容性边界。本轮保留原有声明；额外错误说明按
problem code 声明，其状态来自现有问题目录。任意 transform 不能完整映射为 JSON Schema，
输入边界必须保持可描述；数字转换的上限放在转换器读取的输入段，并有专门测试。

## 为什么选择 Zod

独立契约与共享处理器的架构适用于 Valibot 和 Zod，不能从 schema 库推导出唯一最优方案。
本次选择面向多产品模板的维护与集成成本，同时统一迁移已有消费者，避免长期保留两份业务 schema。

| 维度 | Valibot | 本次选择的 Zod 4 |
| --- | --- | --- |
| oRPC 输入 / 输出接入 | Standard Schema | Standard Schema |
| JSON Schema | 独立官方转换包 | 内置转换及 metadata |
| oRPC 稳定 v1 转换器 | 导出名称带 `experimental_` | `@orpc/zod/zod4` 的 converter 无 experimental 标记 |
| 第三方示例与集成 | 已覆盖主要框架 | 更常见的默认集成，降低后续接入摩擦 |
| 本次迁移成本 | 沿用已有源码更低 | 已迁移表单 resolver、错误 mapper、CMS metadata、脚本和边界测试 |

选择 Zod 不会自动增加 OAuth、MCP 或 CLI 的业务能力。若只补 SDK / CLI，旧 Hono / Valibot 链路
也能实现目标；采用 oRPC 是为了让独立契约直接约束服务端实现。正式依赖固定 stable v1，不混用
当前主站 v2 beta 的示例，也不为 beta MCP 集成替换已验证的认证与工具适配。

体积与启动成本以实际构建为准。MCP SDK 本身也依赖 Zod，不能仅凭业务 schema 的库名推断 Worker
大小。直接 Valibot 依赖已移除；第三方可选 peer 仍可能让锁文件中出现它，这不构成第二套业务 schema。

## SDK 与 CLI

正式 SDK 分发路径为 OpenAPI → Hey API 0.99.0 → 独立 fetch SDK。生成客户端不依赖 Web app、
Worker bindings 或仓库 alias。注入 endpoint、API key / access token 和可选 fetch；CLI 使用同一 SDK。
SDK 有 TypeScript 声明与 problem+json 错误模型，并已验证打包后独立安装。

CLI 使用 Commander 15。操作命令及 flags 从 OpenAPI 派生，默认命令为规范化首个 tag + 原始
operationId，例如 `teams updateTeam`。契约的 `x-cli.command` 可指定友好名称；重复命令、参数
碰撞、缺失 operationId 和不支持的输入形式会使生成失败。CLI runtime 只手写 profile、认证、
输入来源、输出及配置优先级，不维护第二份 endpoint 清单。

SDK 与 CLI 发布包统一输出到根目录 `dist/<command>-sdk/`、`dist/<command>-cli/`，
每个目录包含独立的包清单、文档及运行文件；源码留在 `packages/`。
生成清单的 `publishConfig.directory` 指定发布目录，构建只清理当前 surface 的产物，保留其他目录。
选中的所有 surface 先在临时目录完成编译，再替换交付目录；编译失败保留上一版，替换失败恢复已替换目录。
`pnpm pack:clients` 在各交付目录内生成带版本号的 `.tgz`，统一构建包含此步骤；CI 分别留存公共和管理下载包，
通过 tarball 保留可执行权限。该流程不执行 npm 发布。
Vite 关闭 Vinext 对根目录 `dist/` 的整体清理，各 Web 环境分别清理自己的输出目录，保留 SDK/CLI。
公共与管理 CLI 各自输出单个无后缀命令 `dist/<command>-cli/<command>-cli`，内含 Commander、CLI runtime、生成 SDK、
操作注册表及产品默认配置；复制该文件即可在 Node 22.18+ 环境运行，无需安装包或 `node_modules`。
构建从生成的包清单读取命令路径，提供 Node shebang、可执行权限，内嵌 Commander 的 MIT 许可声明，
并拒绝残留的非 Node 外部依赖。异步入口通过 Node 内置 `createRequire` 加载打包代码所需的
内置模块，使无后缀文件在 ESM、CommonJS 项目及没有包清单的目录中均可直接执行。

```sh
pnpm generate:clients
pnpm check:clients
pnpm build:clients
pnpm test:clients
pnpm pack:clients

dist/xsaas-cli/xsaas-cli profiles set local --endpoint http://localhost:3000
dist/xsaas-cli/xsaas-cli auth login
dist/xsaas-cli/xsaas-cli teams updateTeam --team-id TEAM_ID --name 'New name'
```

生成源代码提交到仓库，dist 是构建产物。CI 验证生成一致性并构建、测试消费者。
`packages/client.config.json` 控制产品名、包名、命令名及环境变量前缀。配置优先级为产品默认值 →
profile → 环境变量 → flags。请求支持生成 flags、JSON body / envelope、文件及 stdin；stdout
提供稳定结果，进度和错误写 stderr，help 可离线使用。完整用法见 [消费者文档](../../packages/README.md)。

## 登录与无浏览器调用

`auth login` 复用授权码 + S256 PKCE。CLI 开启绑定 `127.0.0.1` 随机端口的 listener，验证
callback path、state 和授权服务器，把一次性 code 与 verifier 交给 token endpoint。浏览器 callback
不传 access token。clientId 可配置稳定的预注册身份或 CIMD；未配置时使用发现的动态注册端点。

登录默认将会话写入权限为 0600 的本地文件，目录为 0700；当前没有系统钥匙串适配。会话按产品、
profile 和精确 endpoint origin 绑定。过期自动刷新，锁保护和原子写保证并发进程不会覆盖轮换后的
refresh token。logout 清理本地状态并尝试远端撤销，分别报告结果。

| 场景 | 已实现路径 |
| --- | --- |
| 本机可打开浏览器 | `auth login` 自动打开授权 URL |
| 不能自动打开，但浏览器可访问同机 loopback | `auth login --no-browser` 打印 URL |
| SSH / 容器无同机浏览器、CI | 环境变量或 `--token-stdin` 提供范围受限的 API key，不写凭证文件 |
| 没有现成 API key 的跨机器设备登录 | 尚未实现 Device Authorization Grant，当前 provider 未提供此 grant |

外部 endpoint 要求 HTTPS；本地开发 origin 允许 loopback HTTP。登录不内置 client secret，
不隐式交互、不自动重试写操作；更换 endpoint 不复用旧凭证。设备流需要独立的签发、网页授权、
轮询和原子消费实现，不能只增加一个 flag。

## 验证范围

已验证 schema / 表单消费者、稳定错误码、CMS metadata、输入上限、契约 HTTP 边界、权限先于解析、
转换执行、输出拒绝、CMS 功能开关、MCP 派生、文档 watcher 与启动 import closure。
SDK / CLI 专门测试覆盖真实 loopback HTTP OAuth/API fixture、S256 callback、并发刷新、撤销、
API key、profile / endpoint 隔离、独立 SDK tarball 安装与类型消费，以及无依赖 CLI tarball 离线安装。
CLI 行为测试从仓库外复制的单文件执行，并覆盖 ESM、CommonJS 和无包清单宿主目录、离线 help、真实 loopback
HTTP 调用与可执行权限；测试目录没有 CLI 的 `node_modules` 或相邻资源。

fixture 验证不替代真实 Worker / D1 / KV 与浏览器 consent 联调。真实 API 集成增加了生成 SDK
更新 workspace、HTTP 读取结果一致及跨团队拒绝的测试；原有 HTTP 和 MCP 业务回归继续保留。
全仓 lint、typecheck、unit、integration、Vinext、e2e、fallow 的最终结果以实施任务为准。

## 官方参考

- [oRPC v1 文档索引](https://v1.orpc.dev/llms.txt)
- [定义契约](https://v1.orpc.dev/docs/contract-first/define-contract)与[实现契约](https://v1.orpc.dev/docs/contract-first/implement-contract)
- [oRPC OpenAPI](https://v1.orpc.dev/docs/openapi/openapi-specification)
- [Zod JSON Schema](https://zod.dev/json-schema)与[metadata](https://zod.dev/metadata)
- [Hey API](https://heyapi.dev/openapi-ts/get-started)
- [RFC 8252：本地应用 OAuth](https://www.rfc-editor.org/rfc/rfc8252)
- [RFC 8628：设备授权](https://www.rfc-editor.org/rfc/rfc8628)
