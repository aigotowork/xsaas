---
schema: document
description: 可嵌入 SaaS server、操作契约、服务作用域、应用配置和数据演进设计
---

# 服务端、契约与数据

> [方案入口](README.md) · [迁移映射](migration-map.md) · [实施顺序](migration-plan.md)

本页记录已实施的服务端边界和设计约束；[多应用Delivery](migration-plan.md#已确认的验收拆分2026-11-12)及[Library Delivery](library-read-resilience.md)拥有声明范围内的接收结果，精确接口以原生源码为准。继续采用Vinext、Hono、oRPC/Zod、Better Auth、Drizzle/D1与Cloudflare，不为了拆目录替换整套运行栈。

后续实施以[结构性解决方案](structural-solution.md)细化本文：应用提供唯一注册输入，宿主显式安装当前请求能力，真实第二应用拥有业务写入及历史增量。此前 native 500 已有 workerd 优化 Promise 遗漏请求标签的上游机制与同版本修正证据，见[中央验证](../../../.controller/application-composition/xsaasr-1/central-verification.md#optimized-promise-ownership-upstream-cause-and-compatible-correction)。一般职责重整与该原生机制分别接收。

## 1. 完整 server 的公共能力

应用消费的是可装配的 server：HTTP handler、公开/管理 MCP、认证/OAuth 回调、Webhook、资源响应，以及定时/Queue/email 事件的连接能力。基座默认组合这些实现，宿主选择实际启用的模块、资源和业务贡献。

对内另外暴露领域 services 的正式接口及工厂。业务用例接收它需要的窄能力，例如工作区访问或权益查询；不通过内部 HTTP 绕回自己，也不访问基座私有表。公开 service 不等于公开任意管理能力，后台任务和用户请求获得的能力需要区分。

“完整”指覆盖已有执行边界和业务路径，不要求所有模块静态 import、所有应用启用全部功能，或一个工厂提前构造全部服务。

## 2. 领域模块的完整边界

一个 Billing、Identity 或 Notifications 模块可以包含：

- 正式 service 契约、领域值、纯决策与业务用例。
- 输入输出 schema、public/admin/browser 操作声明和 procedure 绑定。
- 领域查询、原子提交、存储 schema 与供应商适配。
- 与该能力有关的任务处理、幂等/恢复逻辑、默认组合和行为验证。

服务端模块不包含某产品的套餐定义、UI 路由、品牌文案和 env 凭据。客户端功能由 `saas-client`/`saas-admin` 持有，复用模块的纯 schema 和操作契约；技术适配由其运行环境拥有。

小模块只需要少量共置文件。不要按这份列表为每个领域生成一套空目录，也不创建只转发一次的 controller/service/repository 包装。

## 3. 操作事实来源与生成链

```mermaid
flowchart LR
    Modules[基座模块的纯契约贡献] --> Composition[应用最终契约组合]
    Business[应用自己的操作契约] --> Composition
    Composition --> Binding[共用 procedure + 请求能力注入]
    Binding --> Service[领域 service]
    Composition --> HTTP[生成 HTTP 组装与 browser client]
    Composition --> Actions[所选生成 Server Actions]
    Composition --> Docs[public/admin OpenAPI]
    Docs --> Consumers[各自 SDK / CLI / MCP 描述]
```

精确地说，生成输入是 schema、操作元数据和实现绑定；service 由人编写并注入，不从 schema 自动生成。public/admin OpenAPI 客户端、私有 browser client 和 Server Actions 具有同一契约来源，但不是一个可任意互换的运行时 SDK。

目标保留每个表面的一次注册：模块选择后合并各域契约，应用增加业务契约。生成器检查 operationId、路由/方法、schema/表面冲突和必要依赖；不再由应用手抄 controller、路由清单、scope 表和工具清单。

当前生成器检查各表面的 operationId/HTTP 路由，并对合并的 cookie RPC 操作检查 ID 唯一。已经存在的 public/admin 操作不能再复制一份相同 ID 的 browserOperation 来获取 cookie HTTP；应在同一原生操作/域绑定上选择浏览器传输投影（私有路径与 cookie 准入），由生成器派生并调用同一 procedure。它不是第二个业务 operation。新增的纯 UI 聚合读取才声明新的 browser operation。该投影已在 `contracts/browser-http.ts`、HTTP RPC 路由与 browser client 生成器中实现；集成状态与实际验证由 [XSAASR-1](../../../.controller/application-composition/xsaasr-1/task.md) 记录。

实际生成输入是所选应用的 `server/contracts.ts`。Starter 重新导出共享三根，Example 明确选择自身 public/library、空 admin 机器表面及所需 browser 域。domain descriptor 一次提供纯 `contractSource`、native router 模块/导出与 `contextProviders` 或 `createContext`；服务实现和 provider I/O 不在读取契约时执行。修改共享根不代表 Example 自动安装；应用自己的操作也无需回写基座操作清单。具体新增步骤见[API 扩展](../../api/extending.md)，从请求到双应用交付见[契约变更流程](../contract-driven-migration.md#从领域能力请求到双应用交付)。

管理机器 HTTP 的原手写 contexts/固定工厂装配已在源码中改为复用现有 context renderer：生成 `AdminContextProviders`、`generated-admin-context.ts` 与 `contexts/admin/domain-N.ts`，应用组合将其注入 `createAdminApiApp`。native route/guard 的可审计挂载保持，匹配调用完成 bearer、live-admin 与 scope 准入后才取得领域 provider 并传入同一 operation。Actor 使用既有 `getOperationActorId`；Promotion 的共享 context 工厂也接收 operation，避免重建另一份身份选择。CMS 条件与 Action-only 工厂覆盖保持，Example 空 admin 不生成业务叶子。这次源码修改仍需中央双应用生成及实际回归接收，不能复用旧候选证明它已运行。public/admin scope 类型仍来自共享 catalog，应用自有新 bearer scope 需协调该 catalog 及 consent/key/UI 消费者；本次不新增应用 scope registry。

纯契约投影必须可被生成器和浏览器读取，不能为读取操作元数据初始化服务图。`saas-server` 提供显式纯子入口；其依赖闭包不得包含 `server-only`、D1、供应商 SDK、`next/headers` 或应用组合。现有以 `type<T>()` 声明内部投影的输出不能直接宣称具有运行时 JSON 校验，迁为 HTTP 时需选择真实 wire schema。

## 4. 保留四个信任表面

| 表面 | 当前地址/目标关系 | 准入与消费者 |
| --- | --- | --- |
| 公共机器 API | 保留 `/api/v1` 与既有特例地址 | bearer 或契约显式匿名；public scopes、SDK/CLI/MCP |
| 管理机器 API | 保留 `/api/admin/v1`、`/mcp/admin` | 独立 bearer、个人受众、live-admin、admin scopes；独立 document/SDK |
| 私有浏览器 HTTP | 保留 bootstrap/inspector 既有地址；native RPC 投影采用 `/api/browser/operations/<operationId>` | cookie session/verified/live-admin，禁止借 bearer 混用；不进入机器 OpenAPI/MCP |
| 原生协议与资源 | Better Auth、OAuth、Stripe webhook、二进制资源、email 等沿用拥有者 | 使用各自签名、回调、原始 body/流、重试语义 |

`contracts/browser-http.ts` 的 `BROWSER_RPC_BASE_PATH` 是 native RPC 路径的唯一声明；生成浏览器调用复用 operationId 与原生过程，并通过 oRPC 保留 Date、File、undefined 等值。既有 bootstrap/inspector 地址保持各自契约。所有私有路径位于既有非本地化 `api` 段下。后台浏览器操作仍在 browser 契约根，以 `auth: "admin"` 声明 live-admin；不能为了 SPA 登录方便把管理 bearer API 改成“cookie 或 bearer 任意一个即可”。

精确选择由原生 `isBrowserHttpOperation` 拥有：字符串 `serverAction`、显式 `sessionAuth` 或 `browserHttp: true` 选择 cookie RPC。纯私有操作可用 `browserHttp: true, serverAction: false` 保留 HTTP 而不生成框架 Action，无需另填 method/path；已有公共 bearer 操作仍必须声明 cookie `sessionAuth`。直接 HTTP 地址与 RPC 投影分别生成，后者统一采用 POST、同源、拒绝 Authorization、有界 body 与 private/no-store。`browserAction: false` 只省略便利信封，不取消这些准入规则。

前端菜单、页面入口和后端每次操作各有自己的职责。入口检查不能代替操作授权；前端提供的 userId/teamId 不能代替服务端当前身份和对象归属事实。

私有读接口与状态变更分别声明 HTTP policy。不能把当前 POST inspector 的 Origin/body 策略机械复制到所有 GET：浏览器同源 GET 可能不带 Origin；只读接口仍校验身份和受众，写入维持严格 origin/CSRF、内容类型和有界 body。具体准入由 canonical operation 声明，不由页面临时放宽。

## 5. 从 Actions 到 HTTP 的迁移单位

迁移单位是一个已经声明的 operation/procedure，不是一个页面重新造一组接口。

| 可复用部分 | 必须显式适配的部分 |
| --- | --- |
| 输入规则、业务决策、原生 procedure、服务与 repo | 操作的 HTTP method/path、请求大小与 same-origin 策略 |
| operationId、能力开关、角色/受众规则 | cookie 准入、响应 cookie、公开/私有 client 隔离 |
| 领域结果与稳定错误码 | Date/大数/undefined/二进制的 wire 表达、真实响应 schema |
| 既有保存与恢复行为 | Action envelope 与 HTTP problem+json/字段错误的客户端映射 |
| 业务提交后的领域失效逻辑 | Next `revalidatePath`、React Query invalidation、导航、下载等各边界完成行为 |

优先扩展现有 browser HTTP 生成与 operation 管线。保留 `useAppAction` 的反馈和页面回调语义，在 HTTP 调用适配中复用可共用部分；不编写一套手工 fetch/错误/Toast 的第二实现。

当前 `completeTeamAction`、`completeAdminTeamAction` 等完成钩子包含 Next 路径失效。迁移时把领域提交后的共享效果与宿主路径刷新分开拥有；HTTP 成功还需要使当前 SPA 对应 query 失效。保存成功不能依赖恰好还有一个 RSC 页面被刷新。

## 6. 实例与作用域

| 内容 | 作用域 | 约束 |
| --- | --- | --- |
| schema、纯规则、静态 procedure/router | 模块/构建 | 无请求 I/O；共享安全 |
| transport 图与惰性模块加载器 | Worker isolate | 不捕获 principal、租户、D1 session 或首次请求值 |
| session/身份、授权结果、操作上下文 | 请求或单次操作 | 只在适用的请求内复用；管理员事实按规则实时检查 |
| D1 主库/副本 session、请求读取缓存 | 请求或单个任务 | 同一用例共用对应 session，不跨请求存储 |
| scheduler/queue/email 的服务组合 | 当前事件/任务 | 显式 actor/任务权限、原始 ID/时间与重试约束 |

同请求的缓存、只读 session 与 guard 复用既有机制，不因拆包重复查同一 store。HTTP/MCP 没有 App Router cookie/header 作用域；服务只获得传入的领域能力，不自行调用 Next 请求 API。

现有 `RequestTransport` 等能力由每个 HTTP、框架 Action/页面或原生入口明确安装，通用层不得因 scope 缺失自动反向加载 Vinext。当前源码已改为缺 scope 明确拒绝，Host 以 `runWithFrameworkRequest` 包围完整框架调用，HTTP 以完整 invocation 安装 transport；当前可变 header 的 live reader 与 admission promise 分开。POST 写后读取不复用 GET/HEAD 缓存。真实 cookie/headers、写后读取和 Worker 组合已由中央回归接收；原生500的判别与修正证据独立记录，不由源码归属变化推断。

应用调用多个 service 不会自动获得跨模块事务。必须共同提交的持久化写入沿用明确拥有者的语义原子提交能力与同一 D1 batch；供应商或跨 store 后效仍按原有幂等、恢复和提交后失败隔离处理，不建立一个通用“任意 service 都可 rollback”的承诺。

`createSaasServer` 等名称仅是设计示意。落地时使用现有工厂和原生类型，不通过一个巨大的 `services: Record<string, unknown>` 查询器实现组合。

应用工厂依赖共享装配时，显式提供当前选择的目录、provider/scope、时钟和资源能力；它不能调用再次导入该应用工厂的默认组合。默认请求/任务入口可以读取应用选择后委托同一个中立装配实现。商业分析只依赖事件和上下文生产者，不为构造商业服务加载浏览器身份推断；数据库来源仍按原用例惰性取得。

## 7. 应用配置的唯一拥有者

本轮合同收口区分三个输入层次：所有已选能力共用的站点身份；安装某能力才需要的 catalog、key/OAuth、内容或 provider 输入；已经写入数据库的历史词汇。最小应用不需要为第三类伪造第二类生产者。`contracts/policy.ts` 的 `createApplicationSiteIdentity` 是最小入口，完整 constants preset 复用它并继续提供 Starter 的 key/discovery 身份；准确签名由原生声明拥有。Example 只提供所选站点、会话、重定向和 i18n 输入，不再提供 plans/addons 占位。关闭模块后仍保留历史表及快照，不从当前可售 catalog 推导历史字符串的合法集合。

历史 subscriptionPlanId 是持久化 text，可能为 null 或已下架 ID。Workspace、会话与 staff 原始投影保留该字符串；新购买输入、供应商价格解析和需要当前可售选择的结果继续使用应用枚举。跨应用的 staff `TeamBillingRisk` 是另一种只读投影：其 `planId` 与返回的 `plan.id` 配对，使用共享 `TeamPlan` 的值形状，已安装服务仍经应用 `getPlan` 将 null/unknown 映射为默认展示计划，不透传 raw ID，也不定义购买输入。它可经 account impact 纯类型到达未装 Billing 的应用，不要求该应用模拟现售目录或安装运行服务。interval/addon 快照形状属于共享订阅纯模型，不能要求未安装 Billing 的应用再声明一份。此项只调整 TypeScript 归属与准确性，不改变表、默认值、SQL 或任何应用迁移历史。既有两个 selector 的政策仍不同：`getTeamEntitlements` 对未知计划使用摘要默认值，`resolveLegacyPackages` 对未知计划在 active=true/false 时均拒绝 `catalog_unknown_definition`，不会静默发放新权益；新购买 schema 仍拒绝当前目录之外的 ID。

浏览器的完整生成 RPC client 是正式操作消费面。`serverAction` 继续决定框架 Action 及兼容包装的分组；原生 `browserAction: false` 仅省略额外的 Action 信封便利包装，不取消 RPC、HTTP、Server Action、operationId 或准入。没有这项标记的既有消费者保持兼容。生成选择来自 operation 声明，不读取当前 import 数量，也不另设消费者清单。该收口已由[应用合同 Task](../../../.controller/application-composition/xsaasr-1/tasks/application-contract-closure.md)接收，双应用派生/freshness、直接回归、真实消费、严格编译及受影响旅程的适用结果归[中央组合证据](../../../.controller/application-composition/xsaasr-1/central-verification.md#approved-toolproduct-acceptance-split-and-product-evidence-reconciliation-2026-11-12)。旧strict失败保留，已由后续修正及相应通过结果取代当前待办。

| 配置类别 | 应用位置 | 共享实现拥有者 |
| --- | --- | --- |
| app ID、产品名称、URL、公开资源身份 | 应用 `package.json#xsaas`、`config/constants.ts`、`config/site.ts` | 基座提供 schema 与校验；不内置某产品默认品牌 |
| 可安装模块、公共表面与 SPA 挂载点 | `server/contracts.ts`、各领域 `server/` 输入、`client/`/`admin/` 组合与 host 路由 | 各原生组合入口及生成工具；当前没有一个统一 `app.config.ts` 安装清单 |
| locale、工作区模式、CMS 集合、内容来源 | `config/` 的相应领域文件 | locale/workspaces/CMS 模块校验并消费 |
| 商业定义及不可变版本 | `catalog/` | Billing 解析、规则和发布检查 |
| Stripe 等供应商绑定 | `catalog-bindings/` | Billing/供应商适配与历史校验 |
| 商品本地化说明 | `catalog-content/` | 内容和 i18n 工具；不从品牌配置推导 |
| 菜单、screens、主题与产品文案 | `client/`、`admin/`、公开站点文件 | UI 包提供默认能力和明确扩展点 |
| 本地与部署输入定义 | `config/` + `host/.env.example` | 模块贡献变量定义，工具为选定应用生成说明 |
| Worker bindings、资源 ID、环境差异 | `host/wrangler.jsonc`、应用部署定义 | Cloudflare 适配和 setup |
| secrets 与私有工具连接 | 私有 env、Worker/GitHub secrets、仓库外私有目录 | 永不作为 public config、Vite 注入或生成契约的一部分 |
| 运营功能覆盖 | 该应用数据库的既有 feature store | 保留白名单、CAS 版本、审计、开关优先级与 readiness 语义 |

构建期、部署期、运行时的生效时间继续区分。构建排除模块不是运营开关；关闭新购买不能关闭既有支付回调、履约或恢复。已存在的数据不能因为 UI 不再安装某模块而被删除。

应用的资源/容量/meter 注册通过既有领域 adapter 合同接入默认完整组合，customer、Admin、Team 席位及 maintenance 等实际消费者读取同一份选择。应用可以明确注册为空，但共享默认组合不能成为唯一可修改的产品输入位置。纯配置与需要本次资源的工厂分离，不能为传递应用选择而把 Request/session 放入模块级注册。

当前实现以应用 `server/billing.ts` 的 `ApplicationBilling` 为唯一安装输入；已装分支分别提供原生 adapters/runtime/subscriptions、catalog/content 与 provider 工厂，未装分支明确拒绝构造。customer/staff、Team seats/trials、promotion/恢复、scheduler、webhook、资源发现、pricing、Analytics commerce 和 sandbox 均从这一选择取得能力。同次用例向相关工厂传递同一 db/instant；Starter 保留原完整商业定义及供应商语义，Example 显式未装 Billing，其纯 `UninstalledApplicationBilling` 声明不引入完整运行工厂。订阅 `model.ts` 拥有计划值形状和持久化快照词汇，应用拥有当前可售计划 ID 与商业定义；历史 text 不由当前目录收窄。直接回归位于 `composition/billing/application.test.ts`，实际有限接收范围以[中央验证](../../../.controller/application-composition/xsaasr-1/central-verification.md)为准，应用闭包的strict/实际编译图和native/双入口已分别接收；这些有限结果仍不代替原Starter所有条件分支及完整Delivery。

原生身份同样由应用 `server/auth.ts` 选择。Starter full 保留注册、首次验证与 Promotion 同 D1 batch，以及邮件、Analytics、社交/passkey 等原语义；Example password-session 只装真实密码与会话。canonical `password-identity`、`workspace-selection` 子声明被完整 root 重新组合，不复制原生操作。未选认证入口在 Better Auth before hook 对 HTTP 与内部 `.api` 一并拒绝，存储层另拒绝缺少原子 producer 的注册/验证；保留双限流、verified/banned、原生持久化、cookie 鲜读及应用 cookie/secret/origin 隔离。窄 Team caller 与完整服务共用可见性/角色规则，guest 不被管理权限误拒。

选装边界覆盖真实运行调用及编译依赖，type-only barrel和动态import也不能无条件带回完整功能。下列原生拥有者及相应生成、严格编译、实际消费已纳入多应用产品接收；这不证明所有可选配置组合：

| 实际消费者 | 选择与保留保证 |
| --- | --- |
| HTTP、Actions、页面 locale、bootstrap 的当前 cookie 读取及 Team selection | `identity/session.ts` 与原生 `sessions/selection.ts` 读取/选择；复用执行方 current headers、只读 scope、个人工作区及 live authority，POST 不复用旧身份 |
| Starter Account/Team 写入和 scheduler member refresh | `identity/session-lifecycle.ts` 安装真实 bearer purge；复用上述 selection 规则，保留原删除和有界 refresh，没有 no-op 替代效果 |
| password procedures 与完整身份 procedures | `password-response.ts` 只声明密码/验证状态/封禁拒绝，`response-core.ts` 共享原生 APIError 和 HTTP fallback；完整 `response.ts` 继续拥有注册与 proof/token 优先语义 |
| 语言偏好 procedure、Account profile 与 Admin locale 控件 | `AccountAccess`、`AccountProfile` 纯合同及 `createAccountLocalePreference`；匿名不写库，登录者只写自己，存储失败传播；完整 profile 仍执行原 CMS/会话后效 |
| 真正 AdminApp、共享侧栏/账户菜单及应用壳 | 应用供给已选 messages、labels、account links 和 navigation aliases；Starter 显式保留用户详情归属与完整功能，Example 使用自身业务贡献；Ant Design 语言支持表不依赖应用 locale 数量 |

Example 只补真实密码、工作区拒绝和所选公共反馈文案。服务端错误在传输前由原有翻译边界处理，不因此安装 Auth/Team UI；客户端 provider 按实际 scope 供给表单与 Admin 控件。继承的 `free` 计划词汇保持可读，不把未装 Billing 等同于改写历史 schema 默认值。`capability-closure.test.ts` 使用两应用真实 compiler source graph 验证必需入口与未选实现，并以 Starter 完整实现作正控制；它和严格编译、原生行为是不同接收结果。

构建和生成工具接收统一的应用执行上下文，至少标识 app root、host/config/schema/contract 输入、输出、资源配置与测试目标。共享工具不自己猜 cwd、根 Wrangler、根 `.env` 或全局输出。缺少目标应报错；不静默操作 starter。

## 8. D1 schema 与迁移历史

推荐当前阶段每产品一个数据库，基座与其业务表在同一库。这样可沿用当前 D1 session 与跨相关写入的原子 batch；不是为每个模块建数据库。

模块拥有自己的表声明和存储规则，应用的 `db/schema.ts` 组合实际模块表、业务表及必要关系。选择模块前检查 schema 引用闭包；不能移除被已启用模块依赖的身份/工作区表。

现有 starter 必须原样继承 `apps/starter/db/migrations/` 的 SQL、snapshot、journal 与 D1 已应用记录。新应用也需要清楚的初始化路径：首阶段复用审核过的完整基座历史，即使部分模块未启用也可保留相关表。不能将已迁移产品历史按模块拆散、重排或重新生成一个伪初始版本。

后续升级在选定应用的 schema 和真实历史上运行现有 Drizzle 生成流程，只产出该数据库的合法增量。共享模块表变化影响多个应用时，每个应用执行各自升级验收；声明共享不表示十个数据库会同时升级。

正式第二应用须拥有固定继承起点及自己的后续历史，运行配置不持续指向Starter的历史目录。Example已将 `20261102215317_initial_better_auth` 与 `20261103073340_restore_cms_search` 原字节继承到自有 `db/migrations`；manifest、Wrangler与 `db/drizzle.config.ts` 均选择Example自有schema/history。资料表增量已通过原生生成和完整SQL/snapshot审查；[本地数据接收](../../../.controller/application-composition/xsaasr-1/application-library-data-replay-check-result.json)验证fresh重放、固定历史升级和不变重复应用，保留76张既有表定义及完整行。没有远端迁库，也无需重生成已接收增量。

Example的资料条目按workspace与canonical Content reference唯一保存，拥有note、作者引用、时间与revision。member每次先验证原生Team可见性再访问应用repo；staff独立检查live authority。修改/删除按revision CAS，内容下架保留notes；生产只写应用表。相同native procedure经生成私有HTTP供Product和真正AdminApp使用，匿名预览和旧公开operationId保留。未知提交保留原命令、禁止自动重放，只允许显式读取/采用当前事实。[Example domain](../../../apps/example/server/library/README.md)及真实D1/HTTP/生产与独立浏览器已组合接收。后续[Library读取改进](library-read-resilience.md)进一步分离持久笔记、当前新增选择及可失败的元信息，三状态不锁已有笔记，历史locale不由当前可选集合收窄；没有DDL或历史重写。

现有规则继续生效：D1 无通用事务；需要原子提交的写入用同一 batch；不手写 migration、不手改 snapshot；新增列 nullable/unconstrained；生成后完整检查表重建 tripwire；危险重建停止而不应用。

禁用模块先拒绝新操作，保留历史读取、必要恢复和持久化数据。删除表、改变供应商语义、合并租户或集中账号属于独立数据变更，不能夹在目录迁移中。

## 9. Worker 与平台接入

宿主拥有最终 `fetch/scheduled/queue/email` 事件导出、URL 分流和受控 header 转发；共享适配提供可复用实现。保留 OAuth provider 的包裹关系、公开/管理隔离、数据缓存注册及 trace 的事件生命周期。

同一个 API 实例继续供 MCP/OAuth 分发使用。Scheduler、邮件与供应商模块按需要惰性加载；纯 metadata/discovery 预生成，静态入口不得因“完整 server”把全部 schema/SDK 拉入每个冷启动。

KV 每次 put 的 TTL、key prefix 隔离、OAuth 保留空间、Queue 小消息、幂等 ID 和 post-commit effect 失败隔离继续由原有拥有者维护。多个应用默认使用各自绑定；若人为复用 namespace，还必须先解决 key 空间和授权隔离，不能只更改 Wrangler 名称。

## 10. 生成与交付位置

应用的最终契约生成该应用自己的 browser client、公开/管理 OpenAPI、Actions、SDK 和 CLI。共享 `cli-runtime` 与模板只保留一份，品牌/命令名/操作集合由应用 `clients/` 配置拥有。

生产产物按应用隔离，由应用执行上下文定位到 `apps/<app>/.build/{host,client,admin}`；SDK/CLI 交付使用该应用自己的 `clients/` 与生成器配置；每次构建只清理自己的输出。共享工作台仍有独立输出。CI 先构建固定候选，再按应用部署；生成或目录调整本身不发布。

当前 CI 源码已选择 Starter/Example 的生成检查、客户端 build/pack/消费者、集成、生产与独立入口及 artifact 路径。Example 原生账户预置挂在 canonical 两种生命周期的迁移/seed 后、server 启动前；其数据库和状态仍由同一应用 context 确定。依赖/lock、i18n review 与派生、操作/client 生成、增量迁移和全部实际门控由中央接收，源码中存在调用不代表已运行成功。

基座改动随当前 private workspace 包进入应用构建；不以独立 npm 发布为前置条件。应用 SDK/CLI 的身份和版本来自各自 `clients/client.config.json`，build/pack 产物与实际 registry 发布另行区分；admin 消费者继续私有。共享契约、生成器或实现变化必须按真实选择检查两应用：安装方接受变化，未安装方保持可选能力闭包及原有任务。不能只生成 Starter，或为了让 Example 编译而伪造可选模块输入。

影响应用构建输入时重建该应用候选；共享输入影响两应用时分别重建，旧候选保留原证据。`release-command.mjs` 的正式流程要求应用 `release.json`、有效资源/站点配置及 source commit，依次 fresh build、verify、固定字节本地 runtime；并不因普通 build 成功自动具备生产资格。Example 当前没有 release declaration，仍是本地目标：共享变化后可重建并验证其本地生产输出，真实发布前还需在该应用准备并接收生产声明与资源。准备、远端 CI、上传/迁移和部署后的用户场景分别由[生产指引](../../getting-started/production.md)接收，本地双应用验收不覆盖它们。当前执行仍由主控集中负责。

服务端契约、数据与资源兼容要求及验证步骤见[迁移计划](migration-plan.md)。
