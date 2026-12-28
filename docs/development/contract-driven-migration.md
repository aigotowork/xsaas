---
schema: document
status: active
description: 统一契约、领域能力变更、双应用生成与消费者交付指引
---

# 统一契约与公共管线迁移指引

> [文档地图](../README.md) · [领域入口](README.md)

本文保留密码重置试点形成的原则，并说明当前多应用工作区中领域能力的变更和交付路径，供人和多个 Agent 使用。
目标是：**接口事实声明一次，业务实现绑定一次，公共能力集中实现，各入口使用派生产物。**
这里的“一次”指一个权威来源，不要求所有操作使用同一种传输方式，也不要求每个运行时只做一次校验。
当前实现盘点随各批迁移源码更新；公共适配能力变化时同步更新支持边界，实施记录见各批 Task。

本文负责迁移原则、试点边界和检查建议；[实现设计](../api/contracts-and-clients.md)负责技术选型，
[运行机制](../api/internals.md)负责具体接线，[扩展指南](../api/extending.md)负责新增接口步骤。
原生 TypeScript、Zod、oRPC 声明是精确类型和协议的权威来源，文档不另建一份接口清单。

`contextProviders` 的每个原生工厂可声明同形的 `serverActionFactory`，仅在 Actions 投影中覆盖 import/调用/async/member/withOperation/value；HTTP/RPC 继续使用原字段。CMS 的框架工厂由 [Actions 装配入口](../../packages/saas-vinext/src/actions/application-cms.ts)拥有：它组合 server CMS 工厂与 native 路径刷新，不归核心 utils，也不决定产品能力选择。HTTP 完成由响应和 SPA query 负责，scheduler 使用现有发布/缓存窄能力。不能以“存在 RequestTransport”推断领域效果。

浏览器 Action 信封适配保留原生 `ClientRest` tuple：可选输入、必需 context 和完整 options 不被缩成 unary。读取 hook 拥有 AbortSignal 并转交所有底层调用；无输入调用使用 `undefined, options`。这项读取合同不授权 mutation 自动取消、重放或丢弃提交后的恢复描述。

## 1. 已实现、迁移目标与待决策项

| 状态 | 范围 |
| --- | --- |
| 已接线的试点 | 密码重置、忘记密码、邮箱验证、个人资料修改，以及会话撤销、个人推广和 API Key 管理共用各自的 oRPC procedure；内部会话列表保留服务端投影，尚未运行统一验证 |
| 已复用的 UI 能力 | `useAppAction` 接管适用调用的通用提示；业务拒绝、行内错误、重试身份和一次性 secret 展示保留专有回调 |
| 全量源码迁移 | 身份与偏好、团队、账单、管理、CMS 与通信按相同边界接入生成流程；接线与清理记录在[全量实施任务](../../.controller/api-contracts/rollout.md)，统一验收另行进行 |
| 当前公共能力 | 支持显式 session/bearer、实时 cookie-admin、私有浏览器契约、类型化领域依赖、CMS 前置能力检查与浏览器完成回调；类型和协议限制见第 8 节 |
| 本文的 lint 建议 | 后续门禁设计候选；没有因为写入本文就启用新规则、安装工具或开展全仓迁移 |

上述试点及早期批次曾按当时授权暂缓测试或构建；这些历史安排不是当前变更的执行规则。
多应用迁移和后续 Library 的实际接收范围归[当前 Delivery](application-composition/migration-plan.md#已确认的验收拆分2026-11-12)及其中央证据，不能从本页的早期盘点推断全部未验或全部通过。
生成成功不代表编译、授权或运行时验收；Fallow 工具接收与产品接收分开，也不授权继续解释器研究。

## 2. 核心原则

1. **先找已有能力，再写适配。** 优先级为既有业务模块、框架/标准能力、已安装依赖，最后才是必要的自写代码。
   oRPC 已负责 HTTP 解码、输入/输出校验和响应编码，不要在每个接口里重新实现。
2. **同一业务规则只有一个拥有者。** schema 定义字段约束，operation 定义调用策略，service 定义业务决策。
   表单可以在已有 command schema 上增加确认字段，不能复制一份略有差别的密码规则。
3. **共享语义，保留边界。** Server Action 和 HTTP client 都能提供类型化远程调用，但传输协议、序列化、错误形状、缓存和导航语义不同。
   共用 procedure/service，不代表必须生成完全相同的客户端代码。
4. **控制器是执行边界，不是额外文件层数。** `implement(...).use(...).router(...)` 已能承载公共管线与实现绑定。
   不要为每个操作再创建只转发一次的 controller、manager、HTTP handler 和 Action handler。
5. **能派生的事实由机器派生。** 类型、OpenAPI、SDK、CLI、Action 导出、文档和工具描述取自已有契约。
   生成器不生成业务决策，也不能替人决定哪些操作应当公开。
6. **传输无关的业务保持传输无关。** service 接收业务参数和必要领域依赖，不接收 Hono Context、Next Request 或整个框架上下文。
   数据访问继续复用已有 repo/store，不为满足 `controller → service → repo` 的形式制造空包装。
7. **公共策略统一执行，业务授权仍归业务。** 限流、认证入口、scope 和 audience 可进入公共管线；对象归属、当前角色、令牌有效性等仍由对应业务拥有者判断。
8. **使用处保留差异，不重复机制。** UI 配置提示文案，通用 hook 负责显示；页面保留导航、表单重置和弹窗状态。
   不把所有回调清空，也不让通用 hook 猜测每个业务的成功后行为。

## 3. 一份声明，多种派生入口

下图描述当前结构；operation 的 `serverAction` 决定是否生成 Server Action，MCP 也可以明确隐藏某个操作。

```mermaid
flowchart TD
  Schema[共享 Zod schema] --> Contract[oRPC operation 与策略]
  Contract --> Binding[implement 与公共 middleware]
  Binding --> Service[领域 service 与数据访问]
  HTTPContract[公共或管理 HTTP 契约] --> Contract
  BrowserContract[私有浏览器契约] --> Contract
  HTTPContract --> OpenAPI[生成 OpenAPI]
  OpenAPI --> Consumers[文档、SDK、CLI、MCP 描述]
  Contract --> Selection[operation 的 serverAction 声明]
  Selection --> Generated[生成静态 Server Action 导出]
  HTTP[HTTP 请求] --> Hono[Hono guard 与原生 OpenAPIHandler]
  Hono --> Binding
  Generated --> Bridge[公共 Action 适配器]
  Bridge --> Binding
```

契约分三个独立根：`publicContractDomains`、`adminContractDomains` 和 `browserContractDomains`。
前两者声明既有 HTTP 表面；browser 只声明私有浏览器操作，不进入 OpenAPI、SDK、CLI 或 MCP。
同一操作语义和 DTO 一致时直接复用公共/管理 procedure；内部 Date 投影、页面组合命令等不强行改成公开 DTO。
各根按领域绑定 `{ contract, module, router }`，操作自己的 `serverAction` 决定导出，无第二份手工 Action 清单。
新增操作不需要逐项登记，新增领域仍需明确归属并注册一次。

SDK/CLI 发 HTTP 请求；当前 MCP 在可信 principal 上下文内调用 API app，不额外请求自身网络地址。
浏览器引用生成的 Server Action 时，框架为它生成远程调用引用；服务端执行适配器时在进程内调用 procedure。
这不意味着把服务器函数的实现打包进浏览器。

| 责任 | 当前拥有者 | 不应承担的工作 |
| --- | --- | --- |
| 业务输入与表单扩展 | `packages/saas-server/src/modules/<domain>/` 或应用自己的纯契约 | 重复定义 HTTP、Action 各自的业务字段 |
| 操作声明 | `packages/saas-server/src/contracts/`、应用契约与 `server/contracts.ts` 最终选择 | 导入业务 handler、访问数据库、发请求 |
| 实现绑定 | `packages/saas-server/src/runtime/http/routes/authentication/authentication.ts`、`packages/saas-server/src/runtime/http/routes/`、`packages/saas-server/src/runtime/http/admin/routes/` | 再声明一份 schema、限流配置或公开策略 |
| 公共调用策略 | `packages/saas-server/src/runtime/operation/operation.ts` | 读取 Hono/Next 请求全局、替代对象级业务授权 |
| HTTP 入口 | `packages/saas-server/src/runtime/http/gateway.ts`、`packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.ts` | 手工逐接口解析 JSON/query 和包装成功响应 |
| Action 适配 | `packages/saas-vinext/src/actions/contract-action.ts`、`packages/saas-vinext/src/actions/safe-action.ts` | 再绑定一份业务实现、假装已支持所有身份和上下文 |
| 传输生成源/产物 | 所选应用 `server/contracts.ts`、原生 operation 元数据、应用 `generated/` | 维护第二份操作清单、手写重复挂载或手改生成文件 |
| 浏览器反馈 | `packages/saas-client/src/hooks/use-app-action.ts` | 服务端业务、权限判断、默认替页面跳转 |
| 业务用例 | `packages/saas-server/src/modules/account/reset-password.ts` 等领域模块 | HTTP 参数位置、toast、React hooks |

领域小的时候使用少量语义文件，存在独立复杂度再拆 handler、mapper 或子域。
应用组合根不受“所有 index 必须只有 re-export”的工具模块规则支配。更细的组织方式见
[应用层接口与文件组织](../engineering-governance/module-design/application-api.md)。

## 4. 请求、身份与公共管线

### API 地址统一管理，认证由 operation 决定

所有 `/api/*` 由 Worker 交给 Hono gateway，内部可以继续按 browser、webhook、public/admin 分组。
不再在 `apps/starter/host/src/app/api/` 增加并行的业务路由入口。地址不决定操作是否需要认证，`/api/v1` 可以同时包含公开和 bearer 操作。
admin 仍使用独立的契约、scope、应用、OpenAPI 和消费者包，统一方法不等于合并安全边界。

当前 `publicOperation` 中 `auth: "none"` 表示不要求 bearer，并不表示没有业务授权。
密码重置仍必须持有有效 token；`auth: "bearer", scope: null` 则仍要求有效凭证，不能当成匿名操作。
是否暴露 HTTP、Action、MCP 需要明确选择，不应因为加入一个内部用例就自动公开所有入口。

`sessionAuth: "required"` 显式开放需要真实 cookie session 的公共 operation Action；`"verified"` 还要求邮箱已验证。
HTTP 的 `auth: "bearer"`、scope 和 audience 保持原义。选择哪一种必须沿用业务原有前提，不能统一增加邮箱验证门槛。
Action 适配器不构造 bearer principal，也不凭空授予 credential scope。
同一 service 继续处理当前用户和对象权限。公共 bearer operation 未声明 sessionAuth 时不能通过 Action 入口调用；团队权限仍由业务校验，admin 使用独立实时 cookie-admin 准入。

### 公共步骤保留正确顺序

当前 HTTP 链为：匹配 operation → 按策略认证 → 创建请求级 operation context → 执行策略 → 原生 HTTP 解码与校验 → procedure → service → 输出校验/适配。
认证和策略检查必须先于正文解码与字段校验；仅把 guard 移进 procedure middleware 会改变这一顺序。

HTTP guard 与 oRPC middleware 复用同一个 `OperationContext.authorize()` Promise；Action 入口也使用同样机制。
因此入口和 procedure 都能要求先执行策略，同一次调用不会重复扣限流额度。
该 context 每次调用重新创建，不能缓存在模块全局，也不能由客户端输入构造或复用上次授权结果。
它是基础设施上下文，不要求 service 增加一个包含所有公共参数的大对象。

限流并不依赖 Server Action。HTTP 和 Action 适配器都从受信任的请求环境取 IP，统一传给公共策略。
请求头是否可信取决于部署代理与边缘入口，不能把任意客户端可伪造的 `x-forwarded-for` 当权威来源。
无法取得 IP 时沿用已有明确降级策略，不在 service 中临时读取 Next headers。
`rateLimitKey` 默认 `"ip"`；声明 `"user"` 时从已认证身份取用户 ID，缺少身份则拒绝，不能从表单数据取 ID。
个人资料修改的 SETTINGS/user 策略同时适用于 HTTP 与 Action；HTTP 另保留已有的 credential 级总配额。

需要请求事实的 service 只接收实际依赖。`OperationContext.getLocale()` 延迟解析语言，
`getAnalyticsAttribution({userId})` 延迟读取归因。浏览器适配器供应 request locale/web attribution，
HTTP 供应 Accept-Language 协商结果与无浏览器 context 的 rest attribution，不读取 App Router 全局。
忘记密码在未知/封禁账号分支直接成功，不提前解析语言；邮箱验证确认 token 和用户后才读取统计归因。

### HTTP 参数交给原生协议处理

`detailed` 契约可显式区分 `params`、`query`、`body`、`headers`，query 是否存在不能由 `method === "GET"` 推断。
`compact` 则采用 oRPC 原生约定；密码重置使用 `{ token, password }`。不要在应用中另写一份 compact 解码器。
HTTP 错误中按该原生约定标注字段位置，与用 HTTP method 猜测业务输入不是同一件事。

共用业务 schema，不意味着可以任意去掉 detailed 外层结构。当前 Action 适配器接受 procedure 本身的输入形状；
需要扁平业务输入与详细 HTTP 输入同时存在时，应先选定原生能力或一次公共映射方案，不允许每个页面自写拆包规则。

稳定业务错误继续用 `ActionError`；HTTP 返回 problem+json，Action 返回适合 UI 的本地化结果。
输出校验失败不能把含 token、password 或新签发 secret 的结果/cause 写入日志。改变适配器时保留错误码、状态与字段位置，不能只保留“能调用”。
响应 mapper 以 `z.output<typeof responseSchema>` 定型并明确投影公开字段，不能靠类型断言把数据库对象直接变成 DTO。

## 5. 生成与前端使用

Action 暴露决定直接写在唯一 operation 声明中，`publicOperation` 要求显式提供 `serverAction`：

```ts
serverAction: "profile", // 生成到所选应用的 generated/actions/profile.ts
// 或 serverAction: false，不生成 Server Action
```

同一原生操作的 cookie RPC 投影生成完整 `generated/browser/client.ts`。字符串 `serverAction` 默认还选择同组的 Action 信封便利包装；声明 `browserAction: false` 只省略这个包装。RPC/client、原框架 Action、provider、准入和 completion 仍使用同一 native procedure。生成器按声明选择，不扫描调用者，也不维护另一份操作清单。

公共 bearer Action 需要显式 `sessionAuth`；类型约束和生成器拒绝缺少准入声明的组合。浏览器/admin 契约使用各自的认证策略。
已有域新增操作只修改契约和 native implement 绑定，不再维护独立的 Action 操作清单。
新域只在对应的 public/admin/browser 组合根绑定一次纯契约与实现模块/导出名称。
所选应用的公共/管理根派生各自 HTTP 与文档；三个根按操作声明生成静态 `"use server"` async 导出。浏览器私有根可派生私有 HTTP/RPC，不进入机器 OpenAPI、SDK、CLI 或 MCP。
原生 `implement(publicContract).router(...)` 约束组合后的实现覆盖；生成器拒绝同一表面内重复的 operation key/ID/HTTP 路由、同一生成模块内重复的 Action 导出与无效分组。
生成阶段不加载业务服务，Action 产物直接导入所属域 router，避免把全部 API 服务带进每个 Action。消费方直接引用：

```tsx
import { resetPasswordAction } from "@xsaas/app/generated/actions/authentication.ts";
```

唯一生成源的结构改造与实际交付边界见[实施记录](../../.controller/api-contracts/action-source.md)。

不用在每个页面旁再写 `createContractAction(...)`。处理器只依赖原生 capability interface，不能在函数体查找默认服务或导入 application 工厂；具体实现选择留在分组 application 组合。
有业务需要的内联表单提交函数仍可存在：它负责 FormData、表单特有校验和导航，
不是第二份业务操作定义。不要为了删除一个薄文件而把协议逻辑塞进页面。

```sh
pnpm app --app starter generate:clients
pnpm app --app starter generate:clients --check
```

`generate:clients` 包含 HTTP router/Action/browser client 绑定生成，再生成 public/admin SDK 与 CLI；`--check` 检查这些产物是否过期而不写入。目标是 Example 时改用 `--app example`，不要靠 cwd 改变根脚本的 Starter 选择。需要同时刷新消息及保存的 OpenAPI JSON 时使用所选应用的 `generate`；仅操作投影变化可用 `generate:actions`。
普通标识符使用 `.property` 生成引用；仅非标识符属性需要方括号。不要手改产物。
`dev` 和 `build` 启动时刷新 Action 导出。当前没有 Action 契约变更 watcher，开发服务器运行期间新增/删除操作后需要重新生成。
公开方法的 operationId、path、scope、输入/输出和错误码是兼容性边界，移动文件不应改变它们。
生成 CLI 根据 operation security 决定是否读取/刷新凭证，公开操作不应被强制要求先登录。

### 反馈共用，业务回调叠加

密码重置不需要自己写三组 toast 回调：

```tsx
const { execute: resetPassword, hasSucceeded } = useAppAction({
  action: resetPasswordAction,
  feedback: {
    loading: t("toastResetting"),
    success: t("toastResetSuccess"),
  },
});
```

hook 提供默认错误提示、可选加载/成功文案，先执行公共反馈再执行调用者回调。
需要额外行为就叠加 `onSuccess`、`onError` 等，例如刷新资料、重置表单或关闭弹窗；没有额外行为就不写空回调。
只清理当前 hook 创建的加载 toast，导航和卸载时也清理；不用无参数 `toast.dismiss()` 误关其他通知。
`feedback.error: false` 把错误展示交给行内表单或其他 UI，避免双重提示。
后台查询、多步骤 WebAuthn、Ant Design message 等有自己的呈现语义，可以继续使用原生 hook，例外要有实际原因。
客户端反馈不是服务端中间件：服务端统一错误语义，浏览器统一展示，二者各有一个拥有者。

transport 成功不一定代表业务接受。例如推广签到/兑换返回 `ok: false` 时仍是一次正常响应，
调用方按业务码呈现拒绝，不能配置无条件的成功 toast。兑换的 requestKey 在响应未知或业务拒绝时继续保留，明确接受后才清理。
一次性 API secret 的展示也由使用处管理：先交付并保留 secret，用户确认保存后再刷新；刷新失败不能伪装成签发失败或触发重新签发。

## 6. Server Component 与 Client Component 的选择

`"use client"` 标记需要在浏览器执行的组件子树，并不等于关闭首次 SSR。
Server Component 仍是 React/JSX，首次访问可以生成 HTML，不需要变成独立 `index.html`。
浏览器原生支持输入、链接、表单提交，而 HTML 不会自动携带 React 闭包、状态和事件处理器。
需要 `useState`、`useEffect`、`useAction` 或 React 事件处理的部分放在 Client Component 边界内；
不要求它引用的每个子模块都重复写指令，也不要求整页都是 Client Component。

| 参考 | 用途与边界 |
| --- | --- |
| [reset-password.client.tsx](../../packages/saas-client/src/features/auth/reset-password/reset-password.client.tsx) | RHF、客户端校验、反馈和本地成功状态，使用 `useAppAction` |
| [server/page.tsx](../../apps/starter/host/src/app/[locale]/(auth)/reset-password/server/page.tsx) | 演示另一种模式：React Server Component + 原生 form + 内联 Server Action + 提交后重定向 |
| [not-found.tsx](../../apps/starter/host/src/app/[locale]/(auth)/reset-password/not-found.tsx) | 框架约定边界，由 `notFound()` 选择最近适用的边界，不需要显式 import |

两种表单都调用同一生成操作、使用真实 token，成功后 token 被消费。无客户端表单示例自身没有 hooks，周围 layout 和其他组件仍可能有客户端代码。
不要机械删除 `"use client"`，也不要用“没有被 import”判断 `page.tsx`、`not-found.tsx`、metadata 等约定文件无用。
渲染、导航、URL 与客户端工作区的选择另见[渲染与导航模式](../runtime/rendering-and-navigation.md)。

RSC 在服务端直接读取已有 service，不需要为了取得错误 envelope 而调用一层 Server Action。
页面需要的内部投影比公开 DTO 更丰富时，可使用 `resolvePageRead({ operation, read })`：operation 直接引用已有契约，
读取前复用其浏览器准入、限流和 tracing 标识，错误复用 `resolveServerError` / `resolvePageAction`。只有 NOT_AUTHORIZED 重定向，限流等失败仍显示其本地化原因。
这条内部读取不声称经过公开 DTO 的输出校验，也不意味着要扩大 HTTP 公开字段；业务规则和实际读取仍只有一个 service。

## 7. 试点中保留与清理的经验

| 问题或容易重复的做法 | 当前做法 | 后续迁移应保持 |
| --- | --- | --- |
| HTTP 与 Action 容易各实现一次密码重置 | 一份 schema、一份 operation、一次 implement 绑定、一个 service | 修业务只改业务拥有者，两种入口保持语义一致 |
| `app/api` 与 Hono 并行拥有 API 路径 | `/api/*` 汇入 Hono gateway | 地址兼容，浏览器和 webhook 仍按其协议适配 |
| 每个接口手工解析 query/body、编码成功结果 | 原生 `OpenAPIHandler` | 项目代码只保留必要的策略、上下文与错误适配 |
| 页面旁手写极薄 Action 导出 | 域选择 + 集中生成 | 清理旧文件前更新引用，不手改生成产物 |
| 重复 limiter 和各自读取 IP | 共享策略 + 可信请求事实 + 每调用 memo | 不重复扣额度，不把请求上下文侵入 service |
| 每处都写同样的 toast 生命周期 | `useAppAction` + feedback 文案 | 保留真实业务回调，避免全局 dismiss 和重复提示 |
| 因为没有显式 import 就误认 framework 文件无用 | 保留 `not-found.tsx` 等自动发现入口 | 清理同时核对框架和生成器发现路径 |

已清理的代表是页面旁的 `reset-password.action.ts` 和原 `apps/starter/host/src/app/api/` 路由文件，替代入口分别是生成的 Action 与 Hono gateway。
`not-found.tsx` 保留；新增 `server/page.tsx` 是可对照的另一种表单模式，不是强制所有表单都迁成原生提交。
不要把试点路径照抄成每个用例一个目录/文件模板。新业务按现有领域归属组织，公共能力的改动集中到它的拥有者。

本批补充三个迁移参考，精确接线以对应契约和生成域选择为准：

| 场景 | 契约 / 共享实现 | 迁移中保留的差异 |
| --- | --- | --- |
| 忘记密码 | [forgot-password contract](../../packages/saas-server/src/contracts/authentication/forgot-password.ts) / [service](../../packages/saas-server/src/modules/account/forgot-password.ts) | IP 限流、Turnstile、未知/封禁账号不泄露、延迟解析邮件语言 |
| 邮箱验证 | [verify-email contract](../../packages/saas-server/src/contracts/authentication/verify-email.ts) / [service](../../packages/saas-server/src/modules/account/verify-email.ts) | token 授权、promotion、web 归因、session 刷新后消费 token |
| 个人资料修改 | [me contract](../../packages/saas-server/src/contracts/public/me.ts) / [profile service](../../packages/saas-server/src/modules/account/profile.ts) | bearer scope/account 与浏览器 session 分别准入，共用 SETTINGS/user 和公开 DTO |

设置页使用生成的 `updateMeAction({body: values})`，成功后保留 `router.refresh()`；不为这个表单再写一份 Action schema 或输出包装。
旧设置 Action 的 `revalidatePath` 已删除，依赖动态页面与 service 已有的 session 刷新；实际 Vinext 刷新行为留待统一验证。

第二批[实施汇总](../../.controller/api-contracts/migration-batch-2.md)：[会话管理](../../.controller/api-contracts/migration-sessions.md)、[个人推广](../../.controller/api-contracts/migration-customer-promotions.md)、
[API Key 管理](../../.controller/api-contracts/migration-api-keys.md)。契约继续复用 public/me、promotion 和 api-keys，不新增重复的业务定义。
会话列表因设备展示字段更丰富而使用 `resolvePageRead({ operation, read })` 的 RSC 内部读取；它从契约取得准入策略和 tracing 标识。撤销设备使用生成的 Action。推广保留业务结果联合与原重试键；Key secret 在确认保存后才触发页面刷新。
这些源码接线与生成结果不代替后续统一运行时验收。

## 8. 公共适配能力与剩余限制

1. **session 与 bearer 分别准入。** 公共 operation 显式声明 `sessionAuth: "required" | "verified"` 才生成 cookie-session Action，支持 account/team/any audience。
   HTTP 仍执行真实 bearer scope/audience；浏览器不伪造 principal。service 保留实时团队/对象权限检查。
2. **管理准入独立。** admin 契约使用独立 scope/document，Action 经既有 cookie-session、admin 与实时角色检查；HTTP 保留独立 admin principal guard。
   浏览器专用管理操作使用 `browserOperation({auth: "admin", ...})`，不会成为公开的管理 bearer HTTP 端点。
   无框架 Action 的原生 cookie RPC 用 `browserHttp: true, serverAction: false`；已有字符串 `serverAction` 或公共 operation 的 `sessionAuth` 也选择原生 RPC 投影。显式 HTTP 地址另声明 method/path，由同一 browser 组合根派生 client/挂载；实时 cookie-admin 准入由公共适配层执行。
3. **领域依赖由唯一组合声明选择。** descriptor 声明 `contextProviders: {字段: {module, export, ...}}` 或一个 `createContext: {module, export}`，不能两者并用。
   `member` 选择能力组、`value: true` 传递函数值；需要调用上下文的工厂声明 `withOperation: true`。生成器在 Action 和应用 HTTP 组合中派生类型化 provider，不维护第二个 registry。
   `createContractAction({procedure, createContext, onSuccess?})` 要求 `createContext({operation})` 返回含同一 operation 的完整原生初始上下文；工厂只在本次授权/限流后执行。HTTP 按匹配领域注入能力，注册时不创建服务，也不向无关请求构造所有依赖。
4. **前置能力和完成效果各有位置。** CMS 浏览器操作声明 `capability: "cms"`，关闭时在 auth/quota/依赖工厂之前拒绝。
   浏览器缓存刷新等可由领域 descriptor 的 `onSuccess: {module, export}` 叠加，不能侵入共享 HTTP handler。
   完成效果失败会记录错误但不把已提交变更变成失败；导航信号继续交给框架。业务本身的提交后效果仍归业务拥有者。
5. **输出保证必须说清楚。** HTTP 输入/输出使用可生成规范的 Zod schema。内部浏览器输出可用原生 `type<DomainResult>()` 保留 Date/结果联合，
   它只提供类型，不执行运行时输出校验，也不能作为公开 OpenAPI schema；私有 inspector HTTP 可保留内部投影类型，bootstrap 使用原生响应校验与会话日期恢复。
   禁止 `any`/`unknown` 占位或从依赖契约的 handler 循环推导输出。
6. **一份 schema 不等于一次验证。** next-safe-action 和 oRPC 都验证原始输入，service 不再重复 parse；transforms/refinements 必须无副作用。
   消除重复执行需验证库的原生能力和错误行为，不能直接调用内部裸 handler 绕开安全管线。
7. **错误与生成范围仍有限。** 原生输入校验失败映射稳定错误码，输出校验原因脱敏；任意原生错误泛型尚未统一。
   生成器消费三个根的平铺 operation，不支持任意嵌套 router；输入仍要求 Zod，内部输出可使用原生类型 schema。
   根绑定和 `implement` 约束实现集合，生成器发现缺失选择、重复 ID/路径；完全未注册的领域不会凭空被发现，实际公开决定必须由人作出。
   管理机器 HTTP 已在源码中改为从同一 descriptor 派生 typed/lazy provider，仍需中央双应用生成及运行接收。应用专属 bearer scope 没有独立注册输入，仍协调共享 catalog/consent/key/UI。接线与限制见[API 扩展](../api/extending.md#adding-an-endpoint)，不能以生成成功掩盖消费者缺口。
8. **特殊协议保留真实边界。** Webhook 原始正文验签、流式响应、OAuth 协议、原生 FormData/导航 Action 不天然等同普通 JSON operation。
   API 统一归属 Hono，不等于必须使用同一生成接口。密码重置 Server Component 示例保留内联表单适配，复用生成操作，不复制业务。
9. **检查范围和验收分开。** 契约纯度规则及输入上限发现覆盖 browser/authentication 声明；实际适用结果看拥有者证据。
   它们不能证明间接导入、公开决策或真实授权，变更仍需对应类型、路由、Worker 与浏览器验收。

## 9. 多 Agent 迁移方法

每批选择一个有完整入口、业务和消费方的用例集合，不按“一个 Agent 搬全部 Actions，另一个搬全部 HTTP”切割语义。
跨域的生成器、策略类型、错误适配和组合根由一个明确拥有者集成，业务 Agent 不各自修改公共框架。

### 开始一个用例之前

- 找到现有业务 service、schema、Action、HTTP handler 和消费者，写清楚哪些是同一用例，哪些只是名称相似。
- 记录必须保留的地址、operationId、输入/输出、错误码、身份与对象权限、限流维度、UI 结果，不从新实现反推“原有要求”。
- 标记涉及的公共文件和待决策项。遇到第 8 节之外的能力，先确认共享边界，不能私造第二条执行链。

### 实施顺序

1. 复用或提取业务 schema/service，明确 service 前提。既有内部调用若还接收未验证数据，不能随意删掉其验证。
2. 声明唯一 operation，使用 native `implement` 绑定；跨入口策略在同一公共管线接入，领域授权留在业务拥有者。
3. HTTP 接入既有 gateway/adapter；在契约明确 `serverAction` 并生成，新域只在对应 public/admin/browser 组合根绑定一次。不公开的操作保持原可见性，不自动发布 SDK/MCP。
4. 更新消费者。普通反馈使用公共 hook，需要差异时叠加回调；不适用的特殊入口明确保留或单独适配。
5. 更新所有引用后删除旧重复文件；核对框架发现、动态加载、生成注册、测试 mock、文档和外部兼容，不能只看直接 import。
6. 运行所选生成与检查、审查 diff；在同一用例交付中记录实际结果、未验证行为及剩余限制，再进入下一批。

迁移记录放在已有 owning Task 中，至少包含用例与契约、共享 service、入口/消费者、已删文件、未决事项、实际验证。
检查遵守根 `AGENTS.md` 的阶段责任：实现者运行定向检查，最终集成负责人或 CI 运行全量矩阵。
正式整体验收时按根 `AGENTS.md` 选择单元、真实 Worker integration、E2E 与消费者检查，不沿用试点阶段暂缓测试的决定。

### 从领域能力请求到双应用交付

收到“SaaS 基座加/改一个领域能力”时，从用户要完成的任务、原生契约和真实消费者开始。沿已有 Task 维护结论，不另建平行清单。

1. **确定变化的语义和拥有者。** 在现有领域设计中写明触发条件、对象/状态、允许与拒绝、持久结果、失败/恢复及受影响入口。共享规则放在所属模块；只有本产品需要的用例和配置放在应用。仅换传输时保留原 procedure/service，不顺带改业务或公开可见性。设计与现实现矛盾时按[系统排查](systematic-troubleshooting.md#先抽离再定位)修正依据，不能用旧测试或目录证明设计成立。
2. **先改原生事实，再绑定实现。** 复用领域 schema、service interface 和 ports；输入有界、领域规则只有一个拥有者。更新 public/admin/browser operation 的身份、输出、准入与稳定错误，再用 `implement` 绑定 service。无 I/O 的声明与 server-only 实现分开；provider/时钟/存储在应用组合按 invocation 注入，不能从 handler 反向导入默认应用或让 service 读取 Next 请求全局。
3. **选择两个应用的实际组合。** 对照 `apps/starter/server/contracts.ts` 与 `apps/example/server/contracts.ts`，确认共享变化分别被安装、仅经纯类型到达，还是应保持未选。产品专属能力只在本应用注册；共享域新增操作会进入选择整个域的应用，须重新审查暴露面。Example 不因改共享基座而被迫安装 Billing、注册、邮件或完整 Account profile。
4. **处理兼容和历史。** 对照实际已交付契约保留 operationId、HTTP 地址、scope/audience、字段/序列化、错误及重试身份。加必填输入、收窄枚举、改权限或副作用都需要说明消费者升级顺序；不能只看生成 diff。持久化变化按各应用自己的 schema/history 生成增量、审查 SQL/snapshot 和重建 tripwire，不能改写继承历史。未安装模块仍可能保有历史表、旧计划 ID 和恢复责任，详见[服务端与数据](application-composition/server-and-data.md#8-d1-schema-与迁移历史)。
5. **按选择生成并接好消费者。** 由执行 owner 对每个受影响应用运行上述生成命令，审查 `generated/{http,browser,actions,composition}`、OpenAPI 和 `clients/` 的变化；确认 Example 未选表面仍为空。Web/RSC 使用原 service 或生成 Action，Product/Admin 使用各自应用的生成 browser client；机器消费者使用各自 public/admin SDK、CLI 和 MCP。逐一保留表单反馈、query invalidation、导航、一次性 secret、CAS 与未知提交恢复；不能以“生成成功”代替更新真实使用处。公开表面变化同时核对 `modules/content/llms.ts` 和应用 sitemap 的描述。
6. **用场景接收变化。** 先验证规则和直接消费者，再按根检查责任完成所需集成；共享组合或生成器变化须检查两应用的派生 freshness、类型/依赖闭包和受影响真实入口。安装方验证新行为及拒绝/恢复；未安装方验证仍可编译运行且未带回可选能力。涉及用户旅程时覆盖生产宿主与同份 React 的独立 Product/Admin 入口；涉及数据时覆盖 fresh 与既有历史升级。复用未变输入的有效结果，最终矩阵由 integration owner/CI 负责。
7. **形成该应用的新候选，再交付。** 影响某应用运行代码、消息、生成物、依赖、构建公开值、Wrangler 或历史时，为该应用重新构建候选；共享变更影响两应用就分别重建。正式 release 的封存/验证还要求应用生产声明、资源与 source commit；Example 当前无 release declaration，重建本地生产输出不等于取得真实发布资格。纯文档且不影响构建输入时不机械重跑业务矩阵。旧候选和证据保留，只证明各自原输入。提交/PR、远端 CI、固定产物本地运行、线上部署和部署后业务验证分别记录；实际生产步骤由[生产指引](../getting-started/production.md)拥有。

下面两条是当前源码的有限静态推演，供新 Agent 沿真实入口定位，不是本轮运行回执：

| 路径 | 原生声明、实现与实际消费者 | 必须保留及验证的结果 |
| --- | --- | --- |
| Starter 公共 `updateMe` | `modules/identity/schemas/settings.schema.ts` → `contracts/public/me.ts` → `runtime/http/routes/account/me.ts` → Account profile service/ports/repository；public root 被 Starter 选择。设置表单导入 `generated/browser/profile.ts`，框架 Action 在 `generated/actions/profile.ts`；REST 是 `PATCH /api/v1/me`，应用 SDK 导出 `updateMe`，CLI 派生 `account updateMe`，MCP 按相同 operationId 派生工具。 | bearer 要求 `profile:write`/account，cookie 投影要求 verified session，同一次调用 SETTINGS/user；service 只修改本人，DTO 日期为 ISO，持久写入后的作者失效/session 刷新失败不冒充保存失败。Example 未选 me 域，不新增该入口或 profile 运行依赖。 |
| 两应用私有 `setUserLocale` | `contracts/browser/preferences.ts` → `runtime/http/browser/operations/preferences.ts` → `composition/identity/locale.ts` → `modules/account/locale.ts`；两应用选择 preferences 域。`packages/i18n/src/locale-cookie.client.ts` 消费各自 `generated/browser/preferences.ts`，原生 RPC 为 `POST /api/browser/operations/setUserLocale`，同时保留生成框架 Action。 | `auth: none` 允许匿名，SETTINGS/user-or-ip；匿名不写库，登录只写当前用户，repo 失败传播。窄工厂不安装注册/Billing/profile 后效；设备 locale cookie 仍由既有客户端 writer 在切换文档前写入。不进入机器 OpenAPI/SDK/CLI/MCP；Example 的单语言配置无需伪造第二语言。 |

源码内的 SaaS 基座包目前是 `private: true` 的 workspace 包；基座变更随受影响应用构建交付，不要求先发布 npm 包。应用 SDK/CLI 是另一种派生产物，`build:clients`/`pack:clients` 与仓库外消费验证也不等于 npm 发布。只有任务明确选择独立包分发时，才确定版本、exports、依赖/平台边界、兼容基线及发布目标，走实际包发布流程；不要为普通领域变更新造一个基座发布系统。

## 10. 如何及时发现 Agent 偏离

不能靠一个 lint 规则证明整个体系正确。用类型检查约束契约，用 AST 检查局部写法，用生成/发现检查完整集合，
用运行时场景证明授权和效果，不把“存在 middleware”当成“授权正确”。检查层次沿用[工程治理](../engineering-governance/README.md)。

### 现有基础：可以复用，但不夸大覆盖

| 机制 | 已有能力 | 不能证明的部分 |
| --- | --- | --- |
| TypeScript + oRPC `implement` | 输入/输出类型、绑定缺失、policy 必填字段、依赖上下文类型 | 业务语义、路径是否真的挂载、某个错误的 `auth: none` 是否合理 |
| [Oxlint 项目规则](../../tools/lint/oxlint/architecture/index.js) | core 不依赖 app，public/admin/browser/authentication 契约路径不导入 runtime，显式客户端不直接导入 server 能力 | 其他声明路径、传递依赖、计算导入、调用顺序和授权效果，不能仅凭文件名判定角色 |
| [Action 生成检查](../../packages/tooling/src/codegen/generate-server-actions.mjs) + `check:clients` | 已注册三类领域的导出、SDK/CLI/spec 与各自生成输入一致，过期/多余生成文件失败 | 未被选择或未聚合的操作有没有遗漏，以及公开选择是否安全 |
| [路由 policy 审计](../../tests/integration/api-route-policy.test.ts)与[spec 对照](../../tests/integration/api-openapi-spec.test.ts) | 已挂载操作经过 guard、guard 在 validator 前、bearer scope/audience 与文档相符 | 顺序发现仍依赖 `validator` 命名；不证明任意新公开操作的独立授权，不能只比较同源配置 |
| [输入上限检查](../../packages/saas-server/src/contracts/schemas/bounded-strings.test.ts) | 从原生契约发现输入并检查嵌套 string/array 上限 | 任意 schema 变换、整包大小和限额是否符合业务，新增声明路径需进入发现范围 |
| [共享 service 导入检查](../../packages/saas-server/src/runtime/operation/shared-service-imports.test.ts) | 共享 lib/utils 不误用请求域 i18n | 所有 Next request API 的间接使用与跨运行时行为 |
| Vinext/build、消费者和业务测试 | 框架边界、独立 package 消费、真实请求结果 | 仅兼容扫描不能代替编译和浏览器验收，测试也只覆盖实际场景 |
| Fallow audit | 死代码、复杂度、重复和改动风险信号 | 语义相同的业务规则、framework 自动发现、鉴权正确性，全仓目前不是绿色基线 |

### 建议优先补的检查：尚未实现

| 优先级与问题 | 推荐检查方式 | 精确边界与修复方向 |
| --- | --- | --- |
| P0：重新在 `app/api` 增加接口 | 文件发现检查 | 扫描真实源码路由，不靠手写文件名单；要求接入 Hono gateway，特殊机器端点按其拥有者处理 |
| P0：契约、挂载和产物漏一个操作 | oRPC 原生对象、路由表及生成器的双向集合检查 | 纳入 public/admin/browser、公开操作、feature flags、所选 Action 域，不复制第二份 endpoint registry |
| P0：新契约目录没进入检查范围 | 扩展现有纯度规则与发现检查 | browser/authentication 已接入现有规则与输入发现；后续补未注册/未挂载集合与真实违规样例验证，不另维护操作白名单 |
| P0：入口漏接公共策略/重复限流 | 真实绑定/中间件结构检查 + 行为场景 | 拒绝先于正文消费和 service，一次调用只扣一次，下一调用重新授权；不能 grep 一个函数名就算通过 |
| P0：身份与输出错误映射在入口间漂移 | 多入口行为场景 | 相同业务错误码/副作用一致，展示形状允许不同；覆盖 session、bearer、公开 token 与 admin 各自边界，不允许输出校验失败日志泄露 secret |
| P1：已迁移页继续手写重复 Action | Oxlint 导入/调用规则 | 在迁移范围内限制 Action factory，允许生成产物、适配器、真实 FormData/导航 Action 与测试，不全仓禁用 `use server` |
| P1：重复 toast 回调重新出现 | Oxlint 精确导入/调用规则 | 只约束公共提示模式的范围，保留后台读取、行内错误、WebAuthn、Ant Design。无参数 dismiss 单独诊断，合法“关闭所有”有具体例外 |
| P1：业务代码重新读取框架 request context | 扩展现有依赖规则 | 针对明确的共享 service 检查直接引用，适配器合法；间接依赖留给依赖图/构建，不能全目录禁用 next/headers |
| P2：手工 HTTP 编解码、复制 schema/业务实现 | 先评审与重复信号，再加经验证的窄规则 | Webhook/非 JSON/协议适配有合法解析，不以出现 `req.json()`、`GET` 或 `z.object()` 判罪，不自动移动鉴权顺序 |

P0 优先是契约集合、身份与执行顺序；漂亮但脆弱的正则不能替代这些约束。
AST 规则提供文件/行和修复入口，不自动决定业务暴露、合并 schema 或重排副作用。

### 工具选择与下一步讨论

| 工具 | 对本场景的建议 |
| --- | --- |
| 已安装 Oxlint + JS 项目插件 | 首选扩展点；导入限制优先验证已支持的 `no-restricted-imports`，再写少量必要 AST 规则，沿用既有规则说明、真实 parser 正反例和统一 lint 入口 |
| TypeScript/oRPC、生成器 `--check`、现有 Vitest | 分别负责类型、生成漂移、集合和行为，不把所有检查强行写成 lint |
| 现有 Fallow | 继续辅助发现重复/死代码；若采用 architecture/boundaries 能力，先核对当前版本和框架导入解析，再决定是否启用 |
| dependency-cruiser | 当现有工具无法覆盖所需传递依赖/循环/模块入口时评估；先验证 `@/`、type-only、动态导入、Server Action 与生成产物，当前未引入 |
| Semgrep | 后续需要跨调用数据流检查时评估，需核对引擎与许可能力，当前不作为业务授权正确性的证明 |

下一轮先为上述 P0/P1 选择一批真实正确/错误代码作为规则样本，明确诊断、合法例外和漏检范围，
再决定配置原生规则、扩展现有插件还是补集合/行为测试。新检查先针对迁移范围，随迁移扩大，不把历史误报靠全目录忽略隐藏起来。
新自定义规则按[治理规则说明](../engineering-governance/rules.md)登记，工具资料沿用[研究目录](../engineering-governance/research.md)，不建立第二套 lint 框架。

## 11. 参考入口

- [密码重置 operation](../../packages/saas-server/src/contracts/authentication/reset-password.ts)、[实现绑定](../../packages/saas-server/src/runtime/http/routes/authentication/authentication.ts)、[业务 service](../../packages/saas-server/src/modules/account/reset-password.ts)。
- [HTTP adapter](../../packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.ts)、[公共策略](../../packages/saas-server/src/runtime/operation/operation.ts)、[Action adapter](../../packages/saas-vinext/src/actions/contract-action.ts)、[反馈 hook](../../packages/saas-client/src/hooks/use-app-action.ts)。
- [oRPC contract-first](https://orpc.dev/docs/contract/procedure)、[middleware](https://orpc.dev/docs/middleware)、[OpenAPI handler](https://orpc.dev/docs/openapi/handler)。
- [next-safe-action hooks](https://next-safe-action.dev/docs/guides/hooks)、[React use client](https://react.dev/reference/rsc/use-client)、[Server Components](https://react.dev/reference/rsc/server-components)。
- [Oxlint JS plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins)、[type-aware lint](https://oxc.rs/docs/guide/usage/linter/type-aware)、[dependency-cruiser](https://github.com/sverweij/dependency-cruiser)、[Semgrep 数据流](https://semgrep.dev/docs/writing-rules/data-flow/taint-mode/overview)。

外部参考用于解释原生能力，实际支持以安装版本、仓库适配器与验证结果为准。
