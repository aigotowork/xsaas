---
schema: document
description: SaaS 页面、URL 查询状态与客户端工作区的渲染和导航选择原则
---

# 渲染与导航模式选择

> [文档地图](../README.md) · [领域入口](README.md)

本项目同时支持框架页面、页面内查询状态、客户端工作区三种模式。按一段用户任务的需要选择，允许同一站点混用。Starter 的公开站点与认证流程使用 App Router；dashboard、settings、notifications 和完整 Admin 已由受保护的宿主入口挂载纯 React SPA。其他应用按实际选定的任务边界组合。

本文是后续功能的选择依据。[Admin 客户端工作区](../admin-console/client-workspace.md)说明完整管理应用和 CMS 编辑任务的现行边界；[多应用方案](../development/application-composition/client-and-admin.md)说明独立 Vite 与生产宿主如何共用源码。当前任务路径见[任务配方](../development/task-recipes.md)。

当前 invocation 与读取合同的源码已进入结构实施，集中运行接收尚未完成。框架宿主以 `runWithFrameworkRequest({method, run})` 包围真正的 Vinext handler；Actions、内部 RSC read 和 referral handler 也在完整调用外安装此边界。回调在原生框架 context 建立后才读取 headers/cookies；共享服务缺少 RequestTransport 会明确拒绝，不再反向导入框架 fallback。HTTP 的 policy、身份准入、provider、service 与响应完成共用 `runWithHttpOperation`，准入 promise 与当前可变 header 的 live session reader 分开。POST 会屏蔽继承的只读缓存，写后权限读取重新检查原生 session 与 Team membership。

Product `useHttpRead({key, workspaceId, read})` 的 `read({signal})` 必须把 options 转交所有实际原生调用；无输入调用使用 `undefined, options`。键包括会话修订、session/user、locale、实际 workspace、query 和 completion 修订。查询改变、卸载、身份或完成变化终止旧读取；提交前再检查修订，首帧也隔离旧数据。账户密钥的安全元数据只在相同 scopeKey 内保留，completion 修订不属于此保留键。mutation 沿原命令、回执和恢复流程执行，不能按读取策略自动取消或重放。

任务验证分别记录文档 headers/commit/DOM、工作区数据和可用行为。`app-frame.observeAppTask` 在原 History 场景观察真实导航事件，只有原数据断言及筛选交互通过才标记 data-ready/usable；这些阶段不是额外等待门槛，也不改变预算。mutation 仍由既有 promotion 恢复场景区分 durable commit、回执恢复和 UI 关闭。运行正确性、任务完成与冷/暖性能分别接收；Node RPC、HTTP 200、hydrateRoot 或局部 PASS 都不能替代真实 Worker 和浏览器完成。

## 1. 先区分三个问题

| 问题 | 可选方式 | 决策依据 |
| --- | --- | --- |
| 首次显示什么 | 服务端生成页面内容；服务端提供外壳、浏览器生成工作区内容 | SEO、首屏、浏览器依赖、服务端成本 |
| 谁处理后续 URL 变化 | App Router；`nuqs` 更新 query；客户端路由器切换 screen | 是否进入新页面、是否要保留工作区、URL 表达什么 |
| 如何读取和修改数据 | RSC 读取；类型化 HTTP API；Server Actions | 数据合同、复用对象、缓存、提交和错误语义 |

这三个问题分别选择。SSR 页面也可以有本地交互和客户端导航；SPA 也必须在需要时向服务端取数据。API 与 Server Action 是跨端调用方式，不能用来判断界面是否为单页应用。`useAction` 管理 action 的执行和结果状态，不负责工作区路由或完整的数据缓存。

Next.js App Router 提供路由、RSC、SSR、流式输出和客户端导航的整合。本项目通过 Vinext + Vite 使用这些能力；Vite + React 也能搭建 SSR，区别在整合方式和需要自行组合的能力，并非只有 Next.js 能服务端渲染。

## 2. 三种模式

| 模式 | 典型场景 | URL 与导航 | 数据与状态 |
| --- | --- | --- | --- |
| 一：框架页面 | 营销、博客、文档和原生认证流程 | `page.tsx` / `layout.tsx` 定义页面，App Router 处理跨页导航 | RSC 适合初始读取；客户端块处理交互；共享 layout 可持续挂载 |
| 二：页面内 query 状态 | 筛选、排序、分页、页签、展示设置 | 默认使用 `nuqs` shallow 更新 query，不触发框架页面导航 | 本地展示直接更新；服务端数据条件变化时显式读取对应数据 |
| 三：客户端工作区 | 编辑器、多面板工具、复杂运营后台、持续操作的产品功能 | 框架提供一个入口，React Router 负责内部 pathname；query 仍由 `nuqs` 管理 | 持续挂载的工作区壳、客户端数据读取与缓存、明确寿命的草稿和本地状态 |

模式二经常嵌入模式一或三，并不是必须独立部署的第三套应用。模式三也可以与站点其余的 SSR 页面共存。

选择顺序：需要公开搜索和正文首屏，优先模式一；只是同一页面的可恢复条件变化，使用模式二；用户在一个工具内连续处理多种对象、需要内部路径和持续工作区状态，使用模式三。少量按钮和局部状态不足以引入客户端路由器。

公开内容继续采用模式一。Starter 已明确选择模式三承接产品与管理任务，CMS 内容集合的列表、新建、编辑复用同一个 Admin data router；新 screen 加入应用的功能贡献，不重新创建一个框架业务页面。

## 3. Query 默认用 nuqs

query 是可分享、可回退的界面条件，不应默认变成一次新的 RSC 页面请求。新增 query 交互默认保持 `shallow: true`，并根据用户预期选择 `replace` 或 `push`。输入中的关键字通常 replace；值得通过后退恢复的条件切换可以 push。

只读取 OAuth 回调错误、重置密码 token 等框架查询参数时，使用 `next/navigation` 的 `useSearchParams`；不需要为只读参数引入 nuqs 状态或 adapter。可编辑的 query 状态才使用下面的模式。

```tsx
const [query, setQuery] = useQueryStates(
  { search: parseAsString.withDefault(""), page: parseAsInteger.withDefault(1) },
  { shallow: true, history: "replace" },
);
```

以上仅展示选项，需放在对应路由器的 NuqsAdapter 内。不要再以本地 state 保存同一份已提交的 query；表单中尚未提交的输入可以另有局部状态。

| query 的含义 | 更新后的工作 |
| --- | --- |
| 切换已加载内容的展示页签、展开方式 | 直接更新本地视图，不请求无关数据 |
| 服务端列表的筛选、排序、分页 | 使用新条件显式请求有界数据，保留真实 total/cursor；筛选变化按业务规则重置分页 |
| 需要服务端重新生成页面内容的特殊场景 | 明确说明理由后使用框架导航/非 shallow 更新；作为模式一的例外 |

shallow 保证的是避免框架页面导航，不是保证没有网络。数据读取由数据层决定：只让相关条件参与请求键，处理竞态、错误、加载与返回恢复。不能为了避免 RSC 请求而把整个数据集下载到浏览器。

NuqsAdapter 必须与实际拥有导航的路由器匹配。App Router 页面使用 `nuqs/adapters/next/app`；React Router 工作区使用对应主版本的 `nuqs/adapters/react-router/vN`。已安装的 nuqs 提供 v6/v7/v8 适配器；未带版本的入口已弃用，不作为新方案。不能让两个适配器同时竞争同一工作区 URL。若外层框架 adapter 已全局改写 history，要验证嵌套路由器 adapter 是否会再次改写；本项目 nuqs 2.10.2 的 Next/v7 adapter 共存会中断 query flush，因此 CMS 使用 `nuqs/adapters/custom` 的局部适配合同，复用 React Router 导航并直接观察 URL，不再安装第二个全局 history patch。详见参考实现的 query-adapter.tsx。

## 4. 复杂工作区使用成熟路由器

模式三使用 React Router 管理路径、嵌套路由、动态参数、链接、前进后退和未匹配路径。无需手写 `selectView`、监听 pathname 再做条件分支，或自行同步 history 与 React state。

只有路径匹配需求的小工作区可使用 React Router Declarative Mode。包含复杂编辑与离开确认的工作区采用 **Data Mode**（`createBrowserRouter` / `RouterProvider`），使用原生导航阻断和路由懒加载；CMS 集合参考按此选择。Data Mode 可以配合既有类型化数据客户端，不强制所有读取都迁入 loader；每次读取保持一个明确所有者。

当前 ProductApp 通过显式 `routerMode="data"` 提供这一选择，默认保留 Starter 的 Declarative Mode。Example 的 Product 与 Admin 使用共享 `RouterQueryAdapter`，资料 URL 仍由 nuqs schema 解释，写入先以同一 serializer 形成目标，再交所属 router；这样原生 blocker 拒绝时不会被 nuqs 的乐观 setter 提前卸载 dirty 表单。Starter 一般 Admin screen 保留既有 shallow adapter，CMS 保留 router 导航选择。Example 的 back/query/离开保护源码和直接场景已经接入，真实组合行为尚待中央浏览器验收。

这些模式均可作为客户端路由器嵌入，无需接入 React Router Framework Mode 或第二套 Vite 构建插件。若使用 loader，需明确其数据依赖与 `shouldRevalidate`，避免 query 导航重新读取无关数据；nuqs 仍默认 shallow。

```mermaid
flowchart TD
  Entry[框架入口：会话、locale 和工作区启动] --> App[持续挂载的客户端工作区]
  App --> Router[React Router：内部路径与嵌套 screen]
  Router --> Query[nuqs：query 状态]
  Router --> Screen[当前 screen 与交互块]
  Screen --> Data[类型化数据客户端与按需缓存]
  Data --> Server[服务端接口与既有业务服务]
```

图示为模式三的目标。进入或刷新工作区仍可以请求框架入口；内部 screen 切换由浏览器处理，按需加载 JS 和业务数据。减少的是重复的服务端页面构造，并不消除鉴权、数据库查询或持久写入。

工作区内部链接走 React Router。共享 features 通过 `@xsaas/saas-client/runtime/navigation.tsx` 的导航端口处理站内范围与离开边界；框架页面使用 `@xsaas/saas-vinext/i18n/navigation.ts`。保持现有 locale 规则，使用 `localizedPathname` 构造工作区基路径，不另写一套语言前缀算法。

## 5. 渲染和状态寿命

`"use client"` 标记客户端组件边界，不等于关闭首次 SSR。确需浏览器运行的子树可以由客户端入口使用 `dynamic(..., { ssr: false })` 加载。工作区是否首屏渲染内容是明确的架构选择；不能靠把所有文件加上 `use client` 达成 SPA，也不能把已有 RSC children 放进客户端路由器后就认为迁移完成。

| 状态 | 所有者与寿命 |
| --- | --- |
| 当前对象路径、筛选、排序、分页、可分享页签 | React Router / nuqs；URL 为唯一来源 |
| 服务端实体、列表、统计及其新鲜度 | 数据读取层；缓存键包含实际身份、租户及查询范围，提交后定向更新或失效 |
| 工作区级面板、跨 screen 的编辑上下文 | 持续挂载的 provider；确有需要时使用 Zustand |
| 仅当前组件需要的弹窗、选择、展开 | 组件局部状态，离开时按任务规则清理 |
| 需要离开后继续恢复的草稿 | 该域已有草稿机制或显式提升到持久挂载层；刷新恢复另作设计 |

React Router 不会自动保留已卸载 screen 的局部 state；共享 layout 持续存在也不能保证子页面草稿存在。不应默认把所有页面永久挂载。根据实际编辑任务定义保存、离开确认和恢复。

Data Mode 内使用 `useBlocker` 对接未保存离开确认，确认后继续原导航，取消后留在原 screen；刷新、关页和站外离开继续使用 `beforeunload`。不能把“确认后整页跳转”当作工作区内的导航实现。

`React cache` 用于请求内的服务端读取复用，不等于跨页面的浏览器缓存。RSC 数据和本地数据缓存也不会自动互相失效。客户端工作区提交后更新相关查询，避免继续用 `router.refresh()` 作为统一刷新机制。切换账号、租户或退出时清理不再适用的客户端数据。

框架页面的初始读取留在已有服务端边界；SPA 的 Teams、当前账号邀请及管理详情通过生成的 cookie HTTP client 读取，保留邀请失败的局部重试、接受后的即时移除和真实权限检查。团队管理使用原生管理视图，不能用公共 DTO 缺失的字段编造页面数据。消息载荷按实际消费者分开：产品与 Admin 各自声明 provider scope，精确边界和校验见 [i18n 消息资源](../i18n/routing.md#message-resources-and-symbols)。

框架外 HTTP 读取不能依赖 React 渲染器缓存消除重复 I/O。`getPublicConfig` 一次读取运行时功能，将同一 features 快照和 server config 交给纯 `selectAuthProviders`，因此提供方列表与就绪开关来自同一次投影。服务端操作仍读取各自请求的实时开关。

### 请求只读生命周期

Worker 的 Vinext page 入口通过 [request-read-scope](../../packages/saas-cloudflare/src/runtime/request-read-scope.ts) 为每次 GET/HEAD 建立独立的原生 AsyncLocalStorage。它包围 detached layout probe 和实际 RSC render；两者的框架 requestCache 仍保持独立。身份按原始 cookie header 合并进行中的读取，D1 主库优先客户端和容许延迟的副本客户端分别在此范围内复用。后续异步渲染继承所属范围，身份与数据库资源不保存在 isolate 全局缓存中。

POST/Server Actions 遮蔽已有只读范围；身份及 admin/verified-email guards 不使用 React memo，变更后再次读取取得当前 D1 状态。原生 auth endpoint 不进入 page 范围。独立的浏览器 bootstrap 读取自行建立只读范围；后续请求、不同 cookie、机器主体均不复用上一请求的浏览器身份。主库会话保留 `first-primary`，不能为降低调用数改成容忍权限陈旧的副本读取。

一个已验证、未封禁且已有个人工作区的普通身份投影需要三次 D1 调用：原生 session/user join、个人工作区完整性图、全部 memberships/team 投影；活动 custom roles 另外增加一次。首次供应、并发重试、过期/封禁清理、原生续期和页面业务读取单独计算。调用次数由[真实 D1 fixture](../../tests/integration/identity-request-reads.test.ts)约束；毫秒与部署地域仍需实际 trace 对照。

## 6. 接口与边界

先复用现有类型化 API、SDK、服务与 schema。浏览器调用的是可序列化的数据合同；数据库、Cloudflare bindings、会话秘密和业务规则留在服务端。缺少接口时按实际工作路径补齐，不为每个组件重复制造一份协议。

已有 Server Actions 可继续用于合适的表单和提交；`useAction`、RHF 和共享校验规则无需因为更换路由器而替换。HTTP/SDK 更适合可复用读取、取消请求和独立客户端消费。选择取决于合同与调用语义，页面导航不决定传输方式。

工作区入口的会话检查改善入口体验；每次服务端数据读取和提交仍独立执行现有授权。客户端路由、隐藏菜单和首次传下来的角色不能替代这些判断。

## 7. 新功能的设计清单

在功能设计中回答以下问题即可，不必每次创建完整迁移项目：

1. 选择哪种模式，用户任务与首屏/SEO需要是什么？
2. pathname、query 和临时状态分别由谁拥有？直接访问与前进后退是什么结果？
3. 哪些动作纯本地，哪些读取或提交数据？数据合同和刷新范围是什么？
4. 哪些状态需要跨 screen 或刷新保留？未保存退出如何处理？
5. 服务端授权、locale、加载/空/失败、懒加载与未知路径如何处理？

## 8. 参考与适用边界

- [Next.js：Single-page applications](https://nextjs.org/docs/app/guides/single-page-applications)：SSR 与 SPA 能力可以组合。
- [React Router：Picking a Mode](https://reactrouter.com/start/modes)：Declarative、Data 与 Framework Mode 的职责区别。
- [React Router：useBlocker](https://reactrouter.com/api/hooks/useBlocker)：工作区内部导航的阻断与继续；硬刷新和站外离开需另行处理。
- [nuqs：Adapters](https://nuqs.dev/docs/adapters)、[Options](https://nuqs.dev/docs/options)：路由适配器与 shallow/history 选项。
- [本项目 locale 路由规则](../i18n/routing.md)：所有模式沿用的本地化边界。

Next.js 官方说明用于理解架构；本项目运行在 Vinext，React Router 与其导航宿主的集成已在 CMS 参考中覆盖三种语言的 query、内部导航、草稿保护和保存/刷新。实际覆盖与未通过的全仓检查由工作区设计及任务记录维护。
