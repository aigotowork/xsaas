---
schema: document
description: 独立 Vite 开发、Vinext 生产挂载、API 驱动工作区与可组合 Admin 设计
---

# 客户端与可组合 Admin

> [方案入口](README.md) · [服务端与契约](server-and-data.md) · [源码迁移映射](migration-map.md)

本页的确定要求是：业务端与 Admin 都可在各自目录独立启动 React/Vite；线上位于 Next/Vinext 的本地化路径；工作区的业务数据通过 HTTP API。以下是推荐实现，未完成运行验证。

当前职责重整和第二应用方案以[结构性解决方案](structural-solution.md)为共同依据。双入口机制已有源码和局部运行证据，全部旅程未完成；一般设计要求不等于当前实现已经满足。

## 1. 同一源码的两个入口

```mermaid
flowchart LR
    Pure[纯 React App / routes / features] --> Dev[Vite dev/main / createRoot]
    Pure --> Prod[宿主 client boundary / 浏览器懒加载]
    Dev --> HTTP[相对路径 HTTP client]
    Prod --> HTTP
    HTTP --> API[同一个 SaaS + 产品 API]
```

独立 Vite 的 `index.html` 与 `dev/main.tsx` 只负责创建 React 根和提供运行上下文；生产宿主分别渲染同一 `apps/starter/client/src/app.tsx` 与 `apps/starter/admin/src/app.tsx`。开发启动器不被生产导入，也不在 Next React 子树里再调用一次 `createRoot`。

生产仍是一次宿主 Vinext/Vite 编译。应用内的 Vite 配置允许独立开发、预览和隔离验证，不默认要求先构建 SPA，再由 Next 加载另一份 JS。这样保留同源登录、共享 React/provider、已有资源构建和一次发布。

独立 Vite build 如用于前端预览，应输出到该工作区自己的目录；它不是生产宿主构建的隐式前置产物。以后若要独立发布前端，再选择 Vite manifest/资源 base 等协议并增加单独验收。

## 2. 宿主与 SPA 各自负责什么

| 宿主 Next/Vinext | React SPA |
| --- | --- |
| 唯一 `[locale]/layout.tsx`、HTML/lang/dir、公开 SEO/SSR 页面 | 业务 screens、内部导航、表单、交互与局部数据状态 |
| 入口 session/admin 准入、模块是否安装、路径是否由工作区拥有 | 通过 HTTP 读取 session/能力投影和所有工作区业务数据 |
| client boundary、浏览器专用 router 懒加载与可见 loading | React Router、query 状态、query cache、错误/重试 |
| 跨工作区/公开站点的导航接入 | 工作区内的 pathname、history、未保存离开保护 |
| HTTP/Worker 与原生认证协议接入 | 通过生成 client 调用，不直接导入 Actions、server 或 bindings |

入口可以为准入读会话并提供公开的 locale/mount/构建信息；这不变成重新通过 RSC props 传入列表、详情或业务统计的第二条数据链。服务器不对浏览器提供 service 实例、秘密配置或可伪造的管理权限。

`"use client"` 本身不关闭 SSR。含 browser router/DOM 依赖的子树由宿主适配明确处理 SSR 与加载边界；独立 Vite 直接挂载相同组件。不能把 `next/dynamic({ ssr: false })` 留在共享 SPA 源码里。

## 3. URL、深链与导航所有权

推荐新业务工作区由宿主一个 `workspace/[[...path]]/page.tsx` 承接；Admin 最终由 `admin/[[...path]]/page.tsx` 承接。已有 `/dashboard`、`/settings`、认证及公开站点可以继续作为独立框架入口或逐步迁移，不要求先改 URL。

工作区 route 声明中的子路径与 router 的 basename 必须选定同一规则。例如 route 使用相对 `projects/:projectId` 时，basename 为通过现有 locale helper 计算的工作区挂载路径。不能同时在 basename 和每个子路由重复拼上 `/admin` 或 locale。

当前 CMS 的实现不同：basename 只有 locale 前缀，route 自己包含 `/admin/cms/:collection`。迁移可以保留该语义到试点完成，不能仅改一个 basename 使所有深链失效。

服务器 catch-all 负责直达/刷新与入口授权；内部不匹配交给 SPA 的 404。静态兼容 page 与 catch-all 并存时，逐个记录路由拥有者；旧静态路由优先匹配，未删除前不能宣称它已由新 SPA 接管。

导航分工：

- 工作区内部使用 React Router；浏览器后退/前进、replace 与恢复 query 遵守它的状态协议。
- 离开工作区使用宿主适配或站点 navigation；直接打开链接和新标签页仍有有效 URL。
- query 使用适配当前路由器的 `nuqs`，不能让 Next 与另一个 stock adapter 同时 patch 同一 history。
- 语言切换沿用 locale helper、偏好写入顺序和当前可靠的文档导航；不借此迁移改写 locale cookie 拥有者。
- Router 在其挂载范围稳定创建并在离开时 dispose；不为保持草稿把所有 screens 永久挂载。

## 4. 独立 Vite 开发路径

每个产品的 `client/` 和 `admin/` 拥有自己的 package、Vite/TS 配置、HTML、开发入口、主题、路由与 API 配置。共享 Vite preset 只提供公共能力；应用目录拥有端口、mount、proxy 与产品选项。

开发时启动选定应用的真实 host/API，再独立启动对应前端。前端使用相对 `/api/...`，由本应用的 Vite dev proxy 连接对应后端；身份、能力、API schema 与生产一致。组件 Storybook 可使用 fixture，但不能把绕过准入的 mock 当作真实登录/管理流程验收。

有三个必须实际验证的细节：

1. **Origin 与 cookie。** 当前私有 HTTP 使用严格 request URL/Origin 校验。代理需让浏览器可见 origin 与后端的受信任外部 origin 语义一致；只设 `changeOrigin` 不足以证明合法。优先保留外部 host/请求信息并在开发适配明确目标；确需本地 allowlist 时只接受该应用显式声明的开发 origins，生产不继承它。不能伪造 Origin 来跳过 CSRF。
2. **认证返回与 Passkey/OAuth。** 认证页、provider callback 和退出仍由原生 owner 处理；开发的返回地址需明确允许且校验范围，代理转发 `Set-Cookie`。Passkey 的 RP ID/origin、HTTPS/本地 cookie 行为须有真实用例，不能靠已登录缓存判断完成。
3. **同机多应用。** 显式选择 app root、API 目标、端口、缓存和本地资源状态。不同端口不隔离 cookie；不同产品需独立命名或开发 host。starter 保留现有 cookie/key 行为，不能为目录调整失效所有现有会话。

推荐先用现有依赖实现最小开发代理验证，再确定可复用 preset 的精确配置；这不是要求添加另一个公共网关服务。

### 包与编译边界

- 共享 React UI 将 React/React DOM 作为 peer dependency，workspace 统一兼容版本；开发 Vite 与生产宿主验证单实例和 provider 连续性。浏览器入口保留 ESM 与合法 client 边界，不能被预编译过程抹掉 RSC 指令。
- 生产 client boundary 导入工作区公开组件入口，独立启动器仅依赖纯客户端 exports。`@/` 只在自己的 TS project 内表示本地源码，不能作为跨应用读取 starter 私有文件的通道。
- Tailwind/CSS、主题、font、图片和编辑器资源的发现包含真实共享包来源；资源 `base` 与 Router basename 分别配置，检查 lazy chunk/worker/font 的最终地址。
- 独立 Vite 只使用 React/Tailwind 和必要开发插件；不顺带加载 Cloudflare/Vinext/RSC 全套。保留 Vite 对环境文件等私有输入的限制，不把私有 Inspection 存储目录作为静态源。
- 共享 schema/生成 client 的浏览器依赖闭包不得包含 ORM、供应商私钥读取、Next 运行时或 server-only provider。类型检查与真实 host/Vite 构建共同验证，不能用 type-only 标记掩盖实际运行时 import。
- 各应用、host/client/admin 和共享包有明确 TS project；Worker 的全局 Env 与虚拟模块类型只进入相应宿主。使用实际 package exports/既有依赖工具检查边界，不复制一组指向各产品私有路径的全局 alias。

## 5. 客户端数据与 SDK

HTTP 仍由现有 oRPC/Zod 体系生成；SPA 不手写 endpoint 表或为每个页面写 fetch wrapper。应用最终选择的 browser contracts 生成自己的 client，公共/管理 bearer SDK 保持独立。

Admin 在 HTTP client 外使用 **TanStack Query** 管理服务端状态（原生生命周期由 `packages/saas-admin/src/runtime/` 与 `src/app.tsx` 拥有）；它负责 key、去重、新鲜度、取消和 mutation 后的定向失效。依据是工作区的持续导航、对象/列表共享、分页与多应用复用需求。继续使用已有 React Router 和 `nuqs`；Zustand 仅管理真实客户端状态。

采用该缓存层不更换 SDK，不复制 schema，也不让组件先经自己的“service 层”再请求同一接口。若 React Router loader 负责某个页面进入时取数，应读取/预取同一个 query cache；避免 router loader 和组件 effect 各读一次相同数据。

| 状态 | 拥有者与寿命 |
| --- | --- |
| 筛选、分页、排序、当前对象 | URL/`nuqs`，可分享并由 history 恢复 |
| 列表、详情、权限投影 | HTTP client + query cache；按应用、身份、工作区、locale 和参数隔离 |
| 表单输入与 dirty | RHF + 共享 Zod schema；由当前编辑任务拥有 |
| 编辑器选择、多面板布局等客户端状态 | 局部状态，确有跨组件寿命时使用 Zustand |
| session 的客户端展示投影 | HTTP/原生 auth 结果；服务端始终是权限事实来源 |
| Toast、导航、下载、关闭弹窗 | 公共反馈适配 + 页面自己的完成回调 |

默认不为写入自动重试；读请求的重试按错误类型有界设置，401/403/校验失败不重试。带幂等语义的操作由原生契约定义。查询取消应传到生成 client 的 AbortSignal；取消或身份修订后到达的旧响应不能覆盖当前状态。

读取拥有者必须把调用 options/signal 贯通 hook、生成调用者与 fetch；仅丢弃旧响应不等于取消。身份边界包含会话修订和 workspace，不只 userId；复用现有 session/read revision 和 Admin dispose/query 清理，不再建立第二套身份事实。查询切换/卸载和退出终止旧读取，mutation 的取消不能解释为未提交。

HTTP 粒度按用户任务、一致性和独立刷新需要决定。必要时在同一 canonical 契约体系内增加任务级组合读取并复用 service，不按每个旧方法机械增加一个请求；也不为每页建立无语义转发。先测量和核对真实消费者，再收敛启动依赖。

登出、切换账户/租户、权限降级时清理相应 query 和客户端 session 状态。既有 `useFetchSession` 的 revision/abort 逻辑可复用，但 Next `router.refresh` 要移到宿主回调，不能污染独立 Vite 入口。

## 6. 保存、错误与草稿语义

HTTP mutation 的公共反馈适配复用现有“公共反馈先执行、页面回调再叠加”的行为；从稳定 code/字段错误生成本地化提示。不要将 `useAppAction` 原样搬入 Vite，它依赖 next-safe-action 的函数与结果形状。

共同验收包括：提交中避免重复操作；失败保留输入；成功更新 dirty 基线；创建后 replace 到新对象；列表保留筛选和页码；删除最后一行退到合法页；定向失效详情/列表/版本/导航；后效失败显示已提交后的 warning，而不把它显示成可盲重试的写入失败。

保留 CMS 已有两类离开保护：内部路由 blocker 与跨边界/关闭页面的 guard。确认后继续原导航，取消后保留表单。默认不增加刷新或离开后的草稿持久化承诺；若产品需要，作为该业务的明确能力设计。

## 7. 四类 UI 的归属

| UI 类别 | 位置 | 例子 |
| --- | --- | --- |
| 视觉原语 | `packages/ui` | Button、Dialog、表格原语、token、主题协议、通用编辑器视觉能力 |
| SaaS 通用功能 | `packages/saas-client`、`saas-admin` | 工作区切换、账户安全、账单、通知、CMS 管理、用户管理 |
| 框架与站点适配 | `packages/saas-vinext` + 应用 host | RSC metadata、SPA browser boundary、Next Link、Server Action 兼容桥 |
| 产品专属 UI | `apps/<app>/client`、`admin`、host 公开页面 | 产品业务工作台、业务资源管理、品牌首页、产品导航和说明 |

通用功能可以附带默认壳，但消费者可只使用 screens/表单/数据 hook。应用自己的 React SPA 不需要导入默认 SaaS 侧栏才能调用 API。

主题的结构协议来自 UI 包，品牌取值由应用提供。AntD/Base UI/Tailwind 现有使用先保持，不夹带统一视觉重做；在共享根设置 token/provider，保证工作区内部 light/dark、弹层和 focus 行为一致。跨工作区的全局样式、font 与 reset 有一个宿主拥有者；独立开发入口使用同一份主题输入。

## 8. Admin 的组合模型

每个产品的 Admin 由默认管理壳、所选 SaaS 管理功能和产品管理功能组成。模块贡献描述 route/screens、语义导航组、消息资源和所需后端能力；sidebar、breadcrumb、选中状态从该 UI 声明派生，不手写互不一致的第二份菜单。

产品在 `admin/src/routes.tsx` 及自己的 feature 文件中选择这些贡献，配置导航次序或替换壳。类型化 client 由应用运行上下文提供，通用 screen 不导入某产品生成目录。跨应用相同语义的 UI client 接口优先从契约推导；只有确有表示差异时才作窄适配，避免复制操作签名清单。

默认 Admin 仍是平台员工身份。团队 owner 的租户管理不自动获得平台管理员能力；它应由工作区领域和对应浏览器策略授权。跨十个产品的中央运营后台不在本轮目标中。

| 现有 Admin 功能 | 可复用管理功能 | 应用自己的贡献 |
| --- | --- | --- |
| 用户、用户详情、团队、邮箱 blocklist | Identity/Teams screens 和管理操作 | 产品特有客户字段、业务资源入口 |
| Billing 工作台、购买、订阅、履约、操作、审计/复核 | Billing screens 与严格历史语义 | 商品定义、绑定、业务权益展示 |
| Promotion | 活动/权益能力的通用管理 | 本产品活动与业务规则 |
| CMS 集合、媒体、标签、导航 | CMS 工作区与其 HTTP 操作 | 集合定义、内容约束、站点入口 |
| SEO、sitemap、checks、Analytics | 通用检查与分析 UI | 本产品站点来源、事件目录与公开身份 |
| 反馈、邮件、通知 | 通信 screens、模板机制和原生资源适配 | 产品文案、发信身份与业务联系路径 |
| 配置、任务、系统、资源 | 受控运维功能 | 已安装资源与可编辑配置的白名单 |
| 数据库 explorer/Studio | 数据诊断 UI 与专用协议 | 本产品 schema、dictionary、scenario 输入 |
| OAuth app、API key、API 文档 | 凭据/授权管理与发现 UI | 本产品生成的契约与命名 |
| 新产品业务管理 | 无需写入共享包 | 只在该应用 `admin/src/features/` 与业务 server 模块中实现 |

现有用户列表在 `/admin`，用户详情在 `/admin/users/:userId`，不能为方便新组合默默更改成 `/admin/users` 列表。已有 Billing/CMS 深链也先保留。

模块未安装时，不贡献相应 UI 和新操作；运行时功能关闭时，前后端消费同一能力投影并保留历史/恢复行为。route collision、缺依赖、未知功能 key 应在构建/组合时失败，不使用“后注册覆盖前注册”规则。

## 9. API-only Admin 的当前缺口

当前只有 CMS 集合的列表/新建/编辑是 React Router 试点；它的 loader、分页、保存、翻译、版本和媒体等仍使用生成 Actions。多数其他管理页还有 RSC 初始业务读取。`useSignOut`、账户菜单、session 同步和部分懒加载也依赖 Next。

当前私有 browser HTTP 已覆盖 session/public config 和部分数据库 inspector；管理机器 API 不是 cookie 管理后台。要让一个功能独立 Vite 运行，必须覆盖其入口读取、所有交互读写、资源/下载和用户退出，不只是替换主要保存按钮。

数据库 Studio 的本地化 query route 使用专用返回协议；不能直接换成普通 JSON operation 而破坏客户端适配。Prisma Studio、原生 auth、Stripe webhook、流式邮件等按原协议接入，API-only 不等于所有调用都必须长成统一 CRUD JSON。

## 10. 性能与验证依据

独立 Vite 改善开发隔离，SPA 可以保留连续操作上下文并减少内部页面导航开销；它不自动保证首次加载更快。屏幕与编辑器按需加载，locale 按需供给，不能把全部 Admin、图表和编辑器打入业务首包。

验收比较固定源码与相同运行环境下的入口 JS、首次可操作时间、内部切换网络请求、API 次数、重复读取和长任务；先记录基线，再由真实任务确定预算。工作区内部切换不应请求 Next 业务页面/RSC，但仍允许正常 API、chunk 和静态资源请求。

文档 headers/commit、工作区模块/bootstrap/首业务数据、业务提交/恢复与交互结束分别观察，同时保留完整旅程不变量。现有通用测试预算不能自动成为性能 SLO；可以根据有依据的阶段合同调整，但加时不构成性能或 native 500 修复。冷暖、locale、首个流程、并发和 HMR 的条件必须明确，截断记录不能证明事件未发生。

真实浏览器验收包括：独立 client/admin 启动；生产深链刷新；默认和非默认 locale；登录/退出/过期/降权；cookie/Origin/Passkey；列表筛选/分页/后退；未保存离开；读写错误/后效 warning；租户切换不泄漏旧缓存；关闭 CMS；页面 chunk、样式、provider 与 HMR。场景和阶段顺序见[迁移计划](migration-plan.md)。

## 11. 参考与证据

- 当前设计：[渲染与导航](../../runtime/rendering-and-navigation.md)、[CMS 工作区](../../admin-console/client-workspace.md)。
- 本轮源码采样与精确路径：[客户端/Admin 分析](../../../.controller/application-composition/tasks/client-admin-analysis.md)。
- 官方机制：[React Router createBrowserRouter](https://reactrouter.com/api/data-routers/createBrowserRouter)、[React createRoot](https://react.dev/reference/react-dom/client/createRoot)。
- 数据状态选择：[TanStack Query overview](https://tanstack.com/query/latest/docs/framework/react/overview)、[默认行为](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)。须为本产品明确 stale/retry/invalidation，不直接照搬默认值。
- 独立产物是另一种部署选择：[Vite backend integration](https://vite.dev/guide/backend-integration)、[library build](https://vite.dev/guide/build)。这些文档不能证明本仓已实现 manifest 加载或包级 SSR 适配。
