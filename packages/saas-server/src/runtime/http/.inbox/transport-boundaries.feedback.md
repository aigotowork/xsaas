# API 契约、消费方与外部入口审查

2026-11-03 源码审查快照。范围：API ingress、public/admin/browser 契约、生成器、应用调用方、Webhook/Callback 与相邻机器入口。本文记录问题和建议，不作为第二份可维护的 endpoint registry，也不宣称运行时验收完成。

后续实施状态见[迁移任务](../../../../../../.controller/api-contracts/ingress.md)，当前职责见[API 入口说明](../README.md)。下文保留审查时点的事实，已删除的旧 handler 路径仅作为历史定位。

既有设计仍以 [API internals](../../../../../../docs/api/internals.md)、[迁移指南](../../../../../../docs/development/contract-driven-migration.md)与[原迁移任务](../../../../../../.controller/api-contracts/rollout.md)为准。工作区正在并发集成：审查期间旧 Action 模块被其他工作删除，以下集合数字只代表本次读取时点。

## 当前职责与生成关系

| 边界 | 真源与绑定 | 消费方 | 判断 |
| --- | --- | --- | --- |
| Public REST | [publicContractDomains](../../../contracts/public/index.ts) → native implement → generated router → [HTTP adapter](../contract-routes.ts) | 公开 OpenAPI、SDK、CLI、派生 MCP；选定操作也生成 Actions | 主链路已经采用契约，不存在逐操作手写 REST 客户端清单 |
| Admin REST | [adminContractDomains](../../../contracts/admin/index.ts)，独立 scope/document/runtime guard | admin SDK、CLI、MCP、选定管理 Actions | 保持与 public 的可见性和授权边界分离 |
| 私有浏览器业务操作 | [browserContractDomains](../../../contracts/browser/index.ts) → actions/operations → generated Actions | 页面及组件 | 与 `api/browser` 不是同一集合；不自动加入 REST、SDK 或 MCP |
| 浏览器 HTTP、文件、第三方协议 | [gateway](../gateway.ts)、Worker、框架路由与 SDK/provider 自有 handler | 浏览器、外部系统、平台事件 | 需要按协议解释，不能统一理解为“遗漏的业务 API” |

静态核对：`packages/sdk/openapi.json` 有 36 个 operation，`packages/admin-sdk/openapi.json` 有 69 个 operation；各自 operationId 集合与 public/authentication、admin 源码字面声明一致。这不证明完整 wire schema、运行时挂载或产物内容均为最新。browser 源码有 118 处 operationId 字面声明，不属于这两个 SDK 的公开集合。

应用通过生成的 Server Actions 调用同一 procedure 是合理接入，不需要为了“使用 SDK”向自己的 HTTP 地址再发一次请求。CLI 从生成的 operations/SDK 接入；[MCP dispatcher](../../mcp/derived-server.ts)根据派生描述在进程内调用 Hono，保留其策略管线。

## 需要处理的问题

### 既有迁移的生成状态：交付前复核已补齐

初次及二次读取时，22 个被引用的 `actions/generated/*` 模块尚不存在，涉及 87 个非测试源码文件；[admin/index.ts](../admin/index.ts)引用的 `admin/generated-routes.ts` 也不存在。[generator](../../../../../tooling/src/codegen/generate-server-actions.mjs)已实现 public/admin/browser 三种来源。

交付前复核：并发迁移已经补齐这些产物，缺失引用模块数为 0，admin generated routes 已存在；此项不再作为当前阻塞问题。本审查未运行生成器或修复这些文件，不将并行工作的结果归为本次实现。审查中后续读取已经找不到模块级手写 `use server` 的旧 Action 文件，不能把最初读取到的待删除文件继续统计为现存入口。

文件存在和引用完整不等于产物内容、类型与运行时行为已经验收。后续仍由原迁移拥有者核对生成一致性并按根指南验收；不另开操作清单或手改生成产物。

### `api/browser` 混合了不同类型的入口

| 当前 HTTP 入口 | 实际职责及消费证据 | 建议 |
| --- | --- | --- |
| `GET /api/get-session` | Cookie 会话投影；[use-fetch-session](../../../../../saas-client/src/hooks/use-fetch-session.ts)手写 fetch 与 JSON 类型断言 | 定义私有 HTTP wire 契约与派生调用，保留会话投影、cookie、no-store 和刷新语义；不直接以 bearer `/me` 替换 |
| `GET /api/public-config` | [hydrator](../../../../../../apps/starter/host/src/app/[locale]/_components/runtime/public-config-hydrator.tsx)手写 fetch；缓存 HTML 外的运行配置刷新 | 私有 HTTP/bootstrap 契约；保留 GET/no-store，不为生成客户端而公开管理配置 |
| `GET /api/docs/search` | 普通 JSON 搜索；[llms.txt producer](../../../modules/content/llms.ts)还对外推荐此路径 | 纳入明确的公开 HTTP contract/SDK 选择；页面现已引用 `generated/content`，但 HTTP handler 另维护编码、限流与错误语义 |
| `POST /api/feedback` | 无凭据或同源 Cookie JSON 提交；页面现已引用 `generated/feedback` | 共享业务 schema/service 已存在，但 HTTP 尚无 operation；保留其 Idempotency-Key、origin、大小限制与可选会话语义后再接契约，不能直接复用不匹配的 wire 形状 |
| `GET /api/cms-images/*` | R2 图片流、内容类型、ETag、缓存标签 | 保留文件传输适配器，归入媒体/资源职责；不需要生成普通 JSON CRUD 接口 |

以上五个 handler 均为手写 HTTP adapter，不经 `createContractRoutes`。`GET`/`POST` 导出名称保留了框架路由式外形，但实际入口已经由 gateway 显式挂载；名称本身不是运行错误，也不说明仍依赖 `app/api`。

目前 [browserOperation](../../../contracts/browser-operation.ts)只声明 Action，生成器还明确拒绝 browser contract 的 HTTP path；[publicOperation](../../../contracts/public-operation.ts)则将地址前缀固定在 `/api/v1`，HTTP auth 为 bearer/none。因此不能声称现有生成器已覆盖私有 browser HTTP 或旧地址。应先选择需要保留的 HTTP 语义，再在公共适配层扩展，不逐个域私造第二条管线。MCP 暴露仍按契约选择，公开 HTTP 不意味着必须发布工具。

### 已有的具体一致性问题

- [docs-search](../browser/docs-search.ts)返回自定义 `{error, issues}`，429 文案按 locale 翻译；[public-config](../browser/public-config.ts)使用 `{error}`；feedback 使用 problem+json。同一 gateway 并没有使这些 handler 的响应契约自动统一。普通机器 JSON 应统一稳定错误码/问题文档；浏览器展示在客户端翻译。Stripe 与第三方协议应保留各自规定的响应。
- [fetchSessionFromApi](../../../../../saas-client/src/hooks/use-fetch-session.ts)未检查 `response.ok`，将所有可解析 JSON 中不存在的 session 当作 null。传输/服务失败可能被误当成匿名状态；此为源码控制流判断，未进行运行时复现。应区分有效匿名响应和获取失败，再沿用已有 passive refresh 策略。
- feedback 自写 [readFeedbackJson](../browser/feedback.ts)，仓库另有 [readBoundedRequestBody](../../utils/http/bounded-request-body.ts)；两者都有流式字节上限和严格 UTF-8 解码。应复用已有边界能力或先统一必要语义，保留 clone/原流、cancel、空正文及错误映射差异，不直接替换后假定行为相同。
- 文档仍有过期路径：[feedback 文档](../../../../../../docs/communications/feedback.md)仍指向已移除的 `app/api/feedback/route.ts`；本地 AGENTS 中部分内容文件路径也已被内容模块重组替换。应由 owning 文档更新到真实源码，不另维护静态全量路由名单。API internals 的部分迁移当前态已在本次审查期间被并行工作更新，不继续报告旧段落为现存问题。

## Webhook、Callback 和平台事件

Webhook 通常指外部系统主动向本服务投递事件的 HTTP 请求；Callback 是更广义的回传入口或回调动作。登录/支付的浏览器跳转和服务器事件投递在调用者、身份、重试和最终状态判定上不同，不能仅按“外部回来”合并。

| 场景 | 当前入口与拥有者 | 说明 |
| --- | --- | --- |
| Stripe 业务事件 | `POST /api/stripe/webhook` → [stripe adapter](../webhooks/stripe.ts) | 当前发现的唯一业务 HTTP Webhook；原文验签、service 派发、失败重试 ACK 是合理协议边界 |
| Google/GitHub/配置的 OIDC 登录 | `/api/auth/callback/:id` → gateway 的 `/api/auth/*` → [Better Auth](../../lib/auth/server.ts) | 不需要项目手写每个 callback；已核对当前安装的 core callback endpoint，genericOAuth 也复用该入口 |
| 本服务作为 OAuth 授权服务器 | Worker → workers-oauth-provider，authorize/token/register 等 | 与社交登录是两个方向；第三方应用接收自己的 redirect_uri，不要求本服务再添加同名 callback |
| CLI OAuth 返回 | `http://127.0.0.1:<port>/callback` → [CLI runtime](../../../../../cli-runtime/oauth.mjs) | 位于用户本机，不在 SaaS 的 `/api` 目录 |
| Stripe 支付/Portal/Checkout 返回 | [payment-return](../../../modules/billing/payment-return.ts)、billing UI 与 commerce 服务 | 返回页面与 Webhook 分开；页面返回参数不直接替代服务端支付事实 |
| 邮件接收 | `worker-entrypoint.ts` 的 `email()` → [inbound worker](../../../modules/email/inbound/worker.ts) | Cloudflare Email Routing 原生事件，不是缺失的 HTTP Webhook |

此次入口检索未发现其他供应商业务 HTTP Webhook；不据此推断外部控制台中已配置或未配置任何地址，也不证明供应商事件种类全部完成。

## 相邻入口不能漏审

`app/api` 目前不存在接口，但仍有局部浏览器 HTTP 入口：locale 下 admin/database 的 query、explore、scenarios，以及邮件内容下载。explore/scenarios 的 inspector JSON 请求由共享 request-handler 管理准入/输入，却不属于 oRPC；Studio query 有其第三方协议，邮件内容是附件流。其他 route.ts 包括 llms/feed/Markdown/skill 文档及推广跳转，属于内容发布或重定向。

因此管理范围不能只看 `src/api`。普通私有 JSON 操作可纳入私有契约；Studio/下载/内容/重定向保留 native adapter 并说明拥有者，不自动发布到 admin/public SDK。

## 目录建议：按职责收拢，不增加新框架

API 根当前有 24 个 TS 文件，18 个为非测试代码。它们不是 18 个独立 endpoint：包含 operation context/policy/trace、OpenAPI 构建、响应 mapper、生成组合和三个认证业务绑定。

建议在既有迁移生成闭环后做一次有限整理：

- 根保留 `gateway.ts`、公共 app 入口及必要类型；运行时 contract adapter、policy/context/trace 与 middleware 聚合在一个传输职责目录。
- OpenAPI options/document/generated bytes 聚合；public/admin 的文档与可见性边界仍独立。
- authentication/forgot-password/verify-email 移至现有 routes 中的认证域；promotion 的两个 mapper 与其 route 就近放置。
- `browser` 只容纳明确的浏览器 HTTP/bootstrap；媒体流按资源职责归位。`contracts/browser`继续表示私有业务契约，文档明确两者不是一对一映射。
- Webhook 保留供应商协议适配器，登录回调继续交给认证 provider。入口概览可以从挂载与原生声明派生，不增加每个 endpoint 都要再登记的手工 registry。

实施时一起修改唯一 domain binding、生成器目标和导入关系；不保留旧路径 forwarding files，不手改生成文件。

## 本次验证边界

执行了源码与引用检查、JSON OpenAPI operationId 集合对照、tsxctx 消费方阅读；未运行生成、lint/typecheck、业务测试或 build，未调用外部系统，未改运行代码。

按仓库要求执行 `pnpx fallow audit`，exit 1：219 dead-code issues、604 complexity findings、97 clone groups、39 diff-risk findings；扫描共享工作区 4,497 个变动文件，耗时 92.62 秒。日志：`/tmp/xsaas-api-architecture-fallow-20261103.log`。该结果是全仓静态问题集合，不作为本次 API 发现的独立证明，也不代表已完成迁移验收。
