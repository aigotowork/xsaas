---
schema: proposal
description: 将单应用 SaaS 模板演进为可嵌入完整 server、可组合客户端和 Admin 的多应用工作区
status: accepted
models: [../../runtime/rendering-and-navigation.md, ../../admin-console/client-workspace.md, ../../engineering-governance/module-design.md]
deliveries: [./migration-plan.md, ./library-read-resilience.md]
---

# 可组合 SaaS 与多应用架构方案

> [开发与验证](../README.md) · [当前目录职责](../structure.md) · [执行记录](../../../.controller/application-composition/xsaasr-1/task.md)

本文描述已接受的目标；目录迁移已实施，运行支持与验证范围由[当前执行记录](../../../.controller/application-composition/xsaasr-1/task.md)拥有。用户已确认多应用复用完整基座、业务端与 Admin 独立 Vite 开发、线上挂载 Next/Vinext、SPA 业务数据全部通过 HTTP API；下述包边界供实现与维护使用，当前执行顺序以任务的用户授权为准。当前本地源码基线为 `a7815ec`。

## 1. 目标与成功场景

整体审查后，后续设计和实施共同遵守[结构性解决方案](structural-solution.md)。它细化本文的应用装配、执行生命周期、第二应用和工程验收合同；[整体审查](../../../.controller/application-composition/xsaasr-1/systemic-review.md)保留当前缺项和证据限制。物理分包不代表这些合同已实现。

一个产品是一个可独立开发、配置、测试和部署的应用。它选择同一份 SaaS server 能力，直接获得现成接口与协议处理，也能在自己的服务端业务用例中调用基座 service；它可以采用基座客户端和 Admin 功能，也可以提供自己的界面。

| 场景 | 目标结果 |
| --- | --- |
| 修复通用登录、订阅或通知行为 | 修改基座一处，验证受影响应用，各应用分别发布；不再同步十份源码 |
| 新建一个产品 | 在 `apps/<app>/` 定义业务、配置和能力组合，引用 workspace 包 |
| 产品自己的业务界面 | 在该应用的 `client/` 开发纯 React SPA，独立 Vite 启动 |
| 产品自己的后台 | 在该应用的 `admin/` 选择通用后台功能并增加业务管理功能 |
| 复用默认 UI 或完全定制 | 调用相同类型化 client；领域服务与协议管线不因界面选择而复制 |
| 线上访问工作区深链 | Next/Vinext 完成入口准入和宿主渲染，React Router 接管工作区内导航 |
| 业务服务读取权益、工作区或账户能力 | 使用同一请求/任务中注入的 service，在进程内调用 |
| 独立启动 Vite 的开发者 | 使用真实 HTTP API 与 cookie 会话；不依赖 Next 的客户端运行时 |

物理路径 `apps/product-a/` 表示源码、配置与部署责任，不自动成为 URL `/apps/product-a`。默认每产品拥有独立 Worker、域名和数据资源；统一账号或中央后台是另一个产品与信任边界，不由共享源码自动产生。

## 2. 四个关键选择

1. **共享完整能力。** 基座包含操作契约、接口绑定、公共准入、领域服务、存储和任务协议的可复用实现。应用无需重新写一遍 controller。
2. **对外统一入口，对内领域模块。** server 作为少量包消费，内部按真实领域组织；不把每个 service、表或文件变成 npm 包。
3. **同一 SPA 源码，两个启动入口。** 独立 Vite 开发时由 `createRoot` 启动；生产时由宿主的 client boundary 渲染同一个纯 React 入口，并由宿主 Vinext/Vite 编译。生产默认不增加一套 JS bundle 加载器。
4. **共享契约，多种传输。** 继续用现有 Zod/oRPC 操作契约及 procedure/service。SPA 使用生成的 HTTP client；保留尚需使用的 Server Actions 适配，不重写领域规则。

## 3. 组合关系与责任

```mermaid
flowchart TD
    App[apps / 单个产品的组合根] --> Host[Next / Vinext 宿主]
    App --> Server[共享 SaaS server + 应用业务模块]
    App --> Client[产品 React SPA + 通用客户端功能]
    App --> Admin[产品 Admin SPA + 通用管理功能]
    Host -->|挂载| Client
    Host -->|挂载| Admin
    Client -->|同源 HTTP / 生成 client| Server
    Admin -->|同源 HTTP / 生成 client| Server
    Business[应用自己的服务端用例] -->|注入窄能力 / 进程内调用| Services[基座领域 services]
    Server --> Services
    Server --> Storage[D1 / KV / R2 / 外部供应商]
    Host --> Platform[Cloudflare 平台与 Worker 事件适配]
```

图中 HTTP 是运行时调用，源码依赖须遵守：共享包不导入 `apps/`；客户端不导入 server 实现、Next 运行时或 Cloudflare bindings；领域服务不导入宿主组合根；宿主可以组合所有执行边界。平台适配实现领域需要的端口，不能让领域反向读取平台全局环境。

| 维护单元 | 拥有内容 | 明确边界 |
| --- | --- | --- |
| `saas-server` | 完整服务端能力、默认组合、可选择的领域模块、纯操作契约入口 | 不包含某产品的品牌、套餐定义、页面或部署凭据 |
| `saas-client` | 登录/账户/工作区/账单/通知等可选通用 React 功能、HTTP 调用反馈与客户端上下文 | 不自行选择产品路由、菜单或业务规则 |
| `saas-admin` | 默认管理壳、通用管理 screens、各领域管理功能贡献 | 产品可替换壳或只选择部分功能；UI 隐藏不能代替后端授权 |
| `ui` | 基础组件、主题协议、图标和编辑器视觉原语 | 不获取 session、不调用业务接口、不决定导航 |
| `i18n` | 纯 locale/翻译运行时、React provider、声明工具 | locale 列表、默认语言和产品文案由应用提供；Next 适配另属宿主 |
| `saas-vinext` | 宿主页面/SPA 边界、RSC/Actions/i18n 导航适配、可复用站点组件 | 不拥有产品选择与业务界面内部路由 |
| `saas-cloudflare` | Worker 事件、bindings、缓存/请求作用域及原生资源接入 | 不在模块加载时持有当前用户、租户或数据库 session |
| `tooling` | 应用发现、生成、构建适配、setup、检查规则的复用实现 | 所有目标由显式应用上下文给出，禁止隐式回落到根应用 |
| `cli-runtime` | 已有 CLI profile、凭据、OAuth 和调用运行时 | 保持 Node 环境，与 Worker/browser 依赖隔离 |

这些是长期消费边界，不是要求首批一次创建九个空包。先抽完整 server 与双入口客户端，再按真实运行环境和消费者分开。各领域仍在一个 server 包内，默认预设由显式工厂组合，不建立运行时插件容器或全局 service locator。

## 4. 最终目录示意

以下是推荐目标；未出现的具体 helper/子目录由领域按规模决定。完整旧路径去向在[迁移映射](migration-map.md)，不能照此树盲目整体移动。

```text
apps/
  starter/                         现有产品的延续、完整参考应用
    README.md                      本产品运行、场景、组合与配置入口
    AGENTS.md
    package.json                   产品级编排命令
    app.config.ts                  纯应用身份、模块与挂载声明
    config/                        产品配置源与领域扩展定义
      identity.ts                  品牌、公开产品身份
      locales.ts                   支持语言、默认语言
      workspaces.ts                工作区模式
      content.ts                   内容来源与 CMS 集合
      deployment.ts                非敏感部署目标定义
    host/                          Next / Vinext / Worker 宿主
      package.json
      src/
        app/
          [locale]/
            layout.tsx             唯一根布局
            (marketing)/           公开 SSR / RSC 页面
            (auth)/                认证流程入口
            (app)/
              ...                  现有兼容页面与轻量入口
              workspace/
                [[...path]]/page.tsx
              admin/
                [[...path]]/page.tsx
          ...                      sitemap / robots / 机器表示入口
        proxy.ts
      worker-entrypoint.ts
      vite.config.ts
      next.config.ts
      wrangler.jsonc
      worker-configuration.d.ts
      .env.example                 按应用生成；真实 env 忽略
    client/                        产品业务 SPA；不导入 Next
      package.json
      index.html
      vite.config.ts
      tsconfig.json
      dev/main.tsx                 独立 Vite 启动器
      src/
        app.tsx                    与生产共用的 React 入口
        routes.tsx
        features/                  本产品的业务功能
        messages/
        theme.css
    admin/                         产品管理 SPA；不导入 Next
      package.json
      index.html
      vite.config.ts
      tsconfig.json
      dev/main.tsx
      src/
        app.tsx
        routes.tsx                 选取通用管理 screens，添加业务 screens
        features/
        messages/
        theme.css
    server/                        本产品自己的领域与操作
      package.json
      src/
        modules/
        composition.ts             基座与业务依赖的组合
        contracts.ts               本产品对各表面的契约贡献
    db/
      schema.ts                    模块表与业务表的显式入口
      migrations/                  该数据库的完整既有历史与后续增量
      seed.ts
    catalog/                       产品/权益/套餐定义及不可变版本
    catalog-bindings/              供应商环境绑定
    catalog-content/               商品多语言说明
    content/                       本产品可发布文章与文档
    public/                        本产品静态资源；由宿主配置指向
    generated/                     本产品的机器派生产物
      browser/                     纯契约投影与类型化 HTTP client
      openapi/                     public/admin 独立文档
      i18n/
      actions/                     仍需保留的 Actions 桥
    clients/                       本产品 public/admin SDK 与 CLI 源产物
    tests/                         产品 E2E、集成及自己的 fixture
    docs/                          本产品功能与运行方案
  product-a/                       第二个真实消费应用
    ...

packages/
  saas-server/
    src/
      modules/                     identity / workspaces / billing / ...
      runtime/                     HTTP / operation / principal / errors
      composition/                 默认预设与显式组合工厂
      contracts/                   纯操作构造器与合法浏览器子入口
  saas-client/
    src/                           通用功能、数据与反馈适配
  saas-admin/
    src/                           管理壳与各领域管理功能
  ui/
    src/                           视觉原语与主题协议
  i18n/
    src/                           运行时与包级消息声明
  saas-vinext/
    src/                           SPA 挂载、RSC、Actions、公开站点适配
  saas-cloudflare/
    src/                           Worker 事件与平台接入
  tooling/
    src/                           codegen / build / setup / checks
  cli-runtime/                     沿用已存在的 Node 运行时

tools/                             开发产品与工作台，各有自己的配置
  setup/
  design-system-workbench/
  storybook/
  inspection/
  trace-performance/
  metrics-report/
scripts/                           根命令的薄编排与兼容期入口
tests/                             基座跨包契约测试及共享测试工具
docs/                              基座架构、能力与开发说明
.controller/                       执行与验证记录，不进入产品构建
.github/workflows/                 受影响应用检查与独立部署
```

`workspace` 是新业务 SPA 的示意挂载点，不要求现有 `/dashboard`、`/settings` 改名。Admin 先保留现有 `/admin/...` URL。真实 locale 前缀与默认语言省略规则沿用现有 helper；树上的 `[locale]` 不是所有浏览器 URL 都必须显示的前缀。

## 5. 应用如何组装

组合分为三个事实来源，不把所有配置混进一个大对象：

1. **纯能力声明**：该应用选择哪些模块、操作表面与 UI 挂载；可被生成器读取，不构造数据库或 session。
2. **服务端组合**：为请求/任务选择资源与依赖，将基座和业务模块接起来。
3. **客户端组合**：选择 screens、导航、主题与生成 client；不能导入服务端组合文件。

同一应用的 public/admin/browser 操作集合从一次模块选择派生，服务端挂载、OpenAPI、Actions、browser client、SDK/CLI 继续消费对应契约根。客户端菜单由已选择的 UI 功能及当前能力投影决定，不维护第二份业务权限规则。

应用专属配置只在 `apps/<app>/`；共享默认值、校验规则与实现只在对应包。启动命令必须显式选应用，例如“运行 starter 的 host/client/admin”，不能依赖调用者恰好站在哪个 cwd。具体 CLI 语法在工具链迁移中依既有命令确定。

## 6. 已确认的现状与需要改造的边界

| 当前源码事实 | 对目标的意义 |
| --- | --- |
| [public 装配](../../../packages/saas-server/src/composition/public.ts)、[HTTP 装配](../../../packages/saas-server/src/composition/http.ts) 已构建 API/MCP/原生协议图 | 复用该能力，参数化应用选择和依赖；不推倒现有传输实现 |
| [Notifications](../../../packages/saas-server/src/modules/notifications/README.md) 已注入 repo、access、clock | 作为服务作用域和领域边界的参考 |
| [契约根](../../../packages/saas-server/src/contracts/README.md) 派生多个入口 | 继续作为唯一操作事实来源，不新增手写路由清单 |
| [CMS 工作区](../../admin-console/client-workspace.md) 已使用 React Router，但业务读写仍导入生成 Actions | 可以复用路由、交互与业务操作，仍需 HTTP 暴露、client 与反馈适配 |
| [浏览器 HTTP client](../../../packages/saas-client/src/runtime/browser-http-client.ts) 已存在，bootstrap/inspector 已走私有 HTTP | 可扩展现有管线；不能假定所有 Admin 功能已有 cookie HTTP |
| 管理机器 API 使用 bearer、scope、live-admin，与 cookie Admin 分开 | SPA 迁移使用私有浏览器 HTTP，保留管理 SDK/MCP 的独立信任边界 |
| 品牌、站点、商业目录、locale 和工具脚本围绕唯一根应用 | 必须分类迁移与显式化应用上下文，改文件路径本身不足以完成复用 |

## 7. 方案导航与取舍

| 文档 | 回答的问题 |
| --- | --- |
| [结构性解决方案](structural-solution.md) | 应用选择、请求资源和任务验收怎样贯通，两个完整结果单元如何协作及接收 |
| [服务端、契约与数据](server-and-data.md) | 完整 server 如何嵌入、service 如何内部调用、权限/生成/配置/数据库如何演进 |
| [客户端与 Admin](client-and-admin.md) | 双 Vite 入口、宿主路由、API-only、通用/专属 UI 与 Admin 贡献如何组合 |
| [目录迁移映射](migration-map.md) | 当前根目录、`src`、领域、工具、配置与测试逐项去哪里 |
| [迁移与验收](migration-plan.md) | 先迁什么、保留什么契约、每阶段如何验证及回退 |

采用该方案可以同时复用服务、controller、UI 功能和工具链，并保持应用独立。代价是共享包的契约变更会扩大验证范围，跨应用配置与生成目标必须可追踪，客户端拆离 Next 需要清理隐式框架依赖。它适合同团队、同技术栈、多产品长期维护；不承诺共享代码能自动带来更快首屏或任意应用的统一账号。

生产单一宿主编译可以避免默认引入双 React、产物 manifest 加载与两阶段发布。若将来确需独立发布 SPA，则单独引入 Vite manifest、资源 base、CSS、CSP、版本协调与服务端缓存策略；当前没有这项需求，不作为首批必建能力。
