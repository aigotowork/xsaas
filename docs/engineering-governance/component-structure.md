---
schema: document
status: active
description: 组件职责审计、已实施的目录迁移，以及布局、运行时和样式的归属规范
---

# 组件结构与迁移方案

本方案已实施。默认将组件放在最近的页面或模块拥有者下，只有不包含具体业务规则、接口稳定且已有不同场景消费者的通用组合才放入 `packages/saas-client/src/components`。下文现状统计保留改造前的口径，当前进度与检查证据见[实施任务](../../.controller/engineering-governance/tasks/component-structure.md)。配套背景：[架构治理](architecture.md)、[设计系统](../../packages/ui/src/README.md)、[渲染与导航](../runtime/rendering-and-navigation.md)。

## 1. 判断依据与改造前的问题

目标是让后续产品能够明确区分通用能力、页面实现和模块实现，并能从目录预测一次需求应改在哪里。审计方法：清点目录 → 查找 import 与真实消费者 → 检查争议组件的输入、状态和副作用 → 确定最近的共同拥有者 → 列出迁移与拆分要求。

本轮清点 `rg --files packages/saas-client/src/components` 返回的 145 个文件，其中根目录 51 个、TSX 文件 108 个。该口径包括测试、Storybook 和说明文件，不包括隐藏的 `.xmeta.yaml`；不是“145 个组件”。引用定位覆盖 `src` 内的静态导入及字符串形式的动态导入，另核对 Storybook、生成工具与样式入口；未做逐个组件的交互或视觉验收，也不以未找到外部引用断言死代码。

| 当前区域 | 文件数 | 实际职责 | 判断 |
| --- | ---: | --- | --- |
| 根目录 | 51 | 通用组件、运行时、站点导航、应用导航、博客、CMS 等混放 | 主要混乱来源，需要按拥有者拆开 |
| `admin/` | 12 | 后台页面框架、Ant Design provider、账号与资源入口 | 后台内复用，不是全站通用 |
| `analytics/` | 6 | 根级浏览器采集与同意偏好 | 应用运行时；与后台分析页面不同 |
| `api-keys/` | 16 | 创建、权限、撤销、密钥展示及浏览器测试 | 个人设置与团队页面共用的业务模块 |
| `cms-editor/` | 28 | CMS 编辑器、媒体选择、上传、节点适配及样式 | 后台 CMS 业务模块；内部已有分组 |
| `credentials/` | 2 | 凭据台账、OAuth 客户端验证状态 | API/MCP 业务组件 |
| `landing/` | 13 | 首页区块及 Storybook 场景 | 首页私有 |
| `mcp/` | 3 | 连接指引、客户端标识、设置页连接区域 | 混合了跨页面指引与单页组件 |
| `public-site/` | 8 | 定价、更新、恢复、代码片段与信息区块 | 应按消费者进一步下沉 |
| `teams/` | 6 | 团队创建、邀请、成员及团队密钥区域 | 团队页面私有 |

现有体系已有可保留的基础：Shadcn/Base UI 基础组件位于 `packages/ui/src/components/`，通用编辑器能力位于 `packages/ui/src/editor/`，很多后台页面已经使用 `_components`、`_layouts`。本次不需要重新建立 `ui/`，也不需要新增一套与现有领域并行的 `features/`。

## 2. 归属规则

**归属由职责和真实消费者决定；被多个页面使用不等于通用。** 按以下顺序判断：

| 问题 | 位置 | 例子 |
| --- | --- | --- |
| 是基础交互、视觉原语或编辑器基础设施吗？ | 现有 `packages/ui/src/` 对应区域 | Button、Dialog、Sidebar、通用 TipTap 节点 |
| 是不包含特定业务规则的通用组合或展示能力吗？ | `packages/saas-client/src/components/`；规模增长时再按用途分组 | 复制按钮、通用空态、相对时间 |
| 只服务一个页面或路由子树吗？ | 该页面或路由子树的 `_components/`、`_layouts/` | 定价区块、团队邀请、CMS 编辑器 |
| 多个页面共用，但有明确业务含义吗？ | 最近共同路由拥有者的 `_components/<模块>/` | 个人与团队 API key 管理 |
| 已有明确的非页面模块拥有这项展示能力吗？ | 该模块已有的展示入口 | `packages/saas-server/src/modules/content/rendering/` 的正文渲染 |
| 负责应用启动、同步或全局挂载吗？ | 根路由拥有者的 `_components/runtime/` | 会话同步、采集器、全局 provider |

沿用 `_components` 与 `_layouts`，其中下划线标识 App Router 私有组织目录。它们对应“页面下的 components/layouts”，不引入另一套裸目录拼写。不要通过新路由分组改变 URL 或 layout 挂载关系来完成文件整理。

领域规则仍由已有 `src/lib/**`、契约和 schema 拥有，前端业务组件调用其既有公开能力。`src/application/` 已有“服务装配”职责，不能再把页面壳或前端组件放进去。

### 保留在 `packages/saas-client/src/components` 的内容

```text
packages/saas-client/src/components/
  copy-to-clipboard-button.tsx
  confirm-destructive-dialog.tsx
  empty-state-card.tsx
  client-relative-time.tsx
```

这四项只处理复制、确认交互、空态展示和日期展示，通过 props/callback 接收场景信息，没有凭据、团队、CMS 或页面规则。保持浅目录，不为四个文件建立只有一个实现的分类目录。

初稿其余七个候选进一步下沉：Logo、语言切换与主题切换进入站点导航；locale 标识进入根路由的 preferences；分隔线进入 auth；路由刷新错误状态进入 app；现有代码高亮进入跨公开与登录页面的 agent-connection。具备理论复用可能不是提升为全局组件的理由。

通用组件不得导入页面私有实现或自行执行业务操作。业务组件即使被多个页面复用，也归属于最近的共同路由拥有者。

### 路由所属结构示意

以下只展示已有能力的目标归属，不要求创建没有实现的目录：

```text
apps/starter/host/src/app/[locale]/
  layout.tsx                         唯一根布局，保留既有服务端边界
  _components/
    runtime/                         RootShell、provider、同步、采集与全局反馈
    site-navigation/                 导航、页脚、Logo、语言及主题菜单
    preferences/                     当前产品 locale 标识
    agent-connection/                公开文档、集成页和密钥创建共用的连接指引
    content/                         CMS 导航图标的公开阅读与后台适配
    recovery/                        根 not-found 的恢复界面
    verification/                    认证与公开反馈共用的 Turnstile 适配
  _layouts/
    site.layout.tsx                  导航、正文、页脚的空间与插槽
  (auth)/_components/                登录与注册共用的文字分隔线
  (marketing)/
    _components/
      landing/                       首页区块及其 scenarios
      content/                       Blog 与 Docs 共用的目录导航
      content-sections.tsx           关于、联系、安全、状态页共用信息区块
      agent-code-block.tsx           集成与 skills 页共用片段
    _layouts/public-page.layout.tsx  公共信息页的结构
    pricing/_components/             定价独有组件
    changelog/_components/           更新时间线
    blog/
      _components/                   博客卡片、分页、标签、返回链接与空态
      _layouts/hairline-grid.layout.tsx
  (app)/
    _components/
      shell/                         当前登录产品区的导航、菜单与团队切换
      feedback/                      app 页面重试与错误反馈
      api-access/                    API key 管理、scope 与凭据台账
    (dashboard)/
      _components/page-header.tsx    当前只被 dashboard 子树使用的页头
      dashboard/teams/
        create/_components/          创建团队表单
        [teamSlug]/_components/       邀请、改名、移除、撤销及团队密钥区域
    (settings)/settings/api-mcp/
      _components/                   设置页独有的 MCP 连接区域
    (admin)/admin/
      _components/                   后台账号、资源入口、provider、copy 与导航选择
      _layouts/                      admin-page.layout、admin-console.layout 及局部样式
      cms/_components/editor/        CMS 编辑器及其媒体适配

packages/saas-server/src/modules/content/rendering/
  index.ts                           沿用现有正文渲染公开入口
  components/cms-html-body.tsx        正文 HTML 渲染实现
```

`site-navigation` 放在 `[locale]` 下，是因为[营销](<../../apps/starter/host/src/app/[locale]/(marketing)/layout.tsx>)、[法律](<../../apps/starter/host/src/app/[locale]/(legal)/layout.tsx>)和[认证](<../../apps/starter/host/src/app/[locale]/(auth)/layout.tsx>)都消费 `SiteShell`。`api-access` 放在 `(app)` 下，是因为个人设置与团队详情共同消费 `ApiKeysManager`；MCP 连接指引还被公开文档消费，所以它的共同拥有者更高一层。它们都有明确职责，不能统称为 `common/` 或 `shared/`。

## 3. 完整迁移清单

以下 `L` 代表 `apps/starter/host/src/app/[locale]`，`A` 代表 `L/(app)`，`M` 代表 `L/(marketing)`，`D` 代表 `A/(admin)/admin`。这是表格缩写，不新增源码 alias。

### 原九个子目录

| 原位置 | 目标 | 原因与处理方式 |
| --- | --- | --- |
| `components/landing/**` | `M/_components/landing/**` | 首页私有；stories、fixture、preview、feature 文档一起移动 |
| `components/teams/create-team-form.tsx` | `A/(dashboard)/dashboard/teams/create/_components/` | 只有创建页使用 |
| `components/teams/` 其余五个组件 | `A/(dashboard)/dashboard/teams/[teamSlug]/_components/` | 只有团队详情页使用；`team-api-keys` 继续组合共用的 manager |
| `components/api-keys/**` | `A/_components/api-access/api-keys/**` | 设置页与团队页共用；保留 creation、management、permissions 的现有有效分组及浏览器测试 |
| `components/credentials/**` | `A/_components/api-access/credentials/**` | 台账被连接应用列表与密钥管理消费；验证 badge 同属凭据展示 |
| `components/mcp/connect-agent-guide.tsx`、`agent-client-logo.tsx` | `L/_components/agent-connection/` | 文档、集成页、密钥创建共同使用 |
| `components/mcp/mcp-connect-section.tsx` | `A/(settings)/settings/api-mcp/_components/` | 只服务 API/MCP 设置页 |
| `components/admin/account-menu.tsx`、`console-provider*`、`use-admin-copy.ts`、`external-resource-*.tsx`、`navigation/**` | `D/_components/console/` 对应职责组 | 只有后台消费者；copy hook 保留在后台 owner，不提升为通用 hook |
| `components/admin/page.tsx`、`page.test.tsx` | `D/_layouts/admin-page.layout.tsx` 及同行测试 | 是页面结构组件，名称不应与框架 page 混淆；保留 `AdminPage` 的现有消费接口 |
| `components/admin/layouts/console-layout.tsx` | `D/_layouts/admin-console.layout.tsx` | 后台导航与内容区域布局；保留现有客户端边界 |
| `components/admin/contracts.ts` | `D/_layouts/contracts.ts` | 现有声明服务页面布局；迁移时按真实引用核实，不导出后台私有细节 |
| `components/cms-editor/**` | `D/cms/_components/editor/**`（共享图片扩展与阅读样式除外） | CMS 编辑与媒体选择共同拥有；通用 TipTap 能力继续留在设计系统；共享图片扩展进入 `packages/saas-server/src/modules/cms/rendering/cms-image-extension.ts`，阅读样式进入设计系统 |
| `components/analytics/**` | `L/_components/runtime/analytics/**` | 根级采集与同意控制，维持唯一挂载；不是后台 analytics 页的子组件 |
| `components/public-site/pricing/**` | `M/pricing/_components/**` | 定价页私有；analytics card 跟随定价组件 |
| `components/public-site/updates/update-timeline.tsx` | `M/changelog/_components/` | 只有 changelog 使用 |
| `components/public-site/agents/agent-code-block.tsx` | `M/_components/agent-code-block.tsx` | integrations 与 skills 共用 |
| `components/public-site/content-sections.tsx` | `M/_components/content-sections.tsx` | about、contact、security、status 共用 |
| `components/public-site/recovery/recovery-state.tsx` | `L/_components/recovery/` | 真实消费者是根 not-found，不属于 marketing 私有子树 |

### 原根目录全部 51 个文件

| 文件或文件组 | 目标 |
| --- | --- |
| `app-sidebar.tsx`、`app-sidebar-data.ts`、`app-sidebar-data.test.ts` | `A/_components/shell/` |
| `nav-main.tsx`、`nav-projects.tsx`、`nav-user.tsx`、`team-switcher.tsx` | `A/_components/shell/`；可以保留既有子名称，避免无意义改名 |
| `page-header.tsx` | `A/(dashboard)/_components/page-header.tsx`；它依赖 Sidebar，不是任意页面通用页头 |
| `root-shell.tsx` | `L/_components/runtime/root-shell.tsx`；保留 document、消息、SEO 与启动装配职责 |
| `providers.tsx` | `L/_components/runtime/theme.provider.tsx`；区分主题 provider 与应用运行时装配，见下节 |
| `client-messages-provider.tsx` | `L/_components/runtime/`；保留服务端消息读取与 locale 传递行为 |
| `browser-asset-cache.tsx`、`public-config-hydrator.tsx`、`navigation-top-loader.tsx`、`streamed-metadata-hoister.tsx` | `L/_components/runtime/` 的对应能力；它们不是普通可视组件 |
| `session-client-sync.tsx`、`session-hydrator.tsx`、`session-hydrator.test.ts`、`email-verification-dialog.tsx` | `L/_components/runtime/session/`；不同挂载点继续由既有布局决定 |
| `navigation.tsx`、`navigation-shell.tsx`、`navigation-with-cms-links.tsx`、`navigation-with-cms-links-fallback.tsx`、`footer.tsx`、`github-stars-badge.tsx` | `L/_components/site-navigation/`；保留异步 CMS 导航的局部 Suspense 和 fallback |
| `blog-back-link.tsx`、`blog-card.tsx`、`blog-empty-state.tsx`、`blog-pagination-server.tsx` | `M/blog/_components/` |
| `cms-entry-tags.tsx`、`cms-entry-tags-overflow.tsx` | `M/blog/_components/`；当前只被博客详情与卡片使用，名称可简化为 `entry-tags*`，继续使用 source-neutral Content 类型 |
| `hairline-grid.tsx` | `M/blog/_layouts/hairline-grid.layout.tsx`；当前消费者是 authors/tags 列表 |
| `cms-icon.tsx`、`cms-icon.test.ts`、`cms-navigation-node-icon.tsx` | `L/_components/content/`；后台 CMS 导航与公开 Docs 共用，不要迁入 admin 私有目录 |
| `content-table-of-contents-nav.tsx` | `M/_components/content/`；Blog/Docs 共用，目前还依赖 CMS 的目录节点类型与扁平化函数，不能只改路径就认定完全通用 |
| `cms-html-body.tsx` | `packages/saas-server/src/modules/content/rendering/components/`；已有 ContentBody 是它的真实消费者，避免让 lib 反向导入页面实现 |
| `api-scope-grid.tsx`、`api-scope-disclosure.tsx` | `A/_components/api-access/scopes/`；它们表达当前 API scope 目录与凭据业务 |
| `captcha.tsx` | `L/_components/verification/captcha.tsx`；认证与公开反馈共用的 Turnstile 应用适配，依赖部署配置，不是纯视觉原语 |
| `copy-to-clipboard-button.tsx`、`confirm-destructive-dialog.tsx`、`empty-state-card.tsx`、`client-relative-time.tsx` | 保留为 `packages/saas-client/src/components` 的四项通用组合 |
| `logo.tsx`、`locale-switcher.tsx`、`theme-switch.tsx` | `L/_components/site-navigation/` |
| `locale-flag.tsx` | `L/_components/preferences/` |
| `separator-with-text.tsx` | `L/(auth)/_components/` |
| `page-error-state.tsx` | `A/_components/feedback/` |
| `highlighted-code.tsx` | `L/_components/agent-connection/`；先解耦 CMS 样式 |

### 原 `src/layouts` 的归属

| 原位置 | 当前归属 |
| --- | --- |
| `src/layouts/public-page-layout.tsx` | 移至 `M/_layouts/public-page.layout.tsx`；目前全部消费者属于 marketing |
| `src/layouts/NavFooterLayout.tsx` | 站点装配进入 `L/_components/site-navigation/site-shell.tsx`，空间部分由 `L/_layouts/site.layout.tsx` 接收 navigation/footer/children；原文件混合了结构与异步内容装配 |

当前没有需要保留在根 `src/layouts/` 的跨场景结构，该目录已移除；未来出现真实兼容消费者时，再从局部布局提升。

## 4. 已拆分的职责

### 主题与运行时装配

[原主题 provider](../../apps/starter/host/src/app/[locale]/_components/runtime/theme.provider.tsx) 曾同时挂载 `RouterChecker`、`SessionClientSync`、`EmailVerificationDialog`，名称隐藏了路由进度、会话同步和身份反馈。

当前由 `runtime/root-shell.tsx` 显式组合这些能力，主题 provider 只包装 `next-themes`；导航进度在 `navigation-progress.tsx`，邮箱反馈在 `session/session-feedback.tsx`。保留挂载顺序、context 可见性、现有主题 script 与反馈 lazy/Suspense 行为。

### 正文阅读与 CMS 编辑

[正文阅读](../../packages/saas-server/src/modules/content/rendering/components/cms-html-body.tsx) 与[代码高亮](../../packages/saas-client/src/features/shared/agent-connection/highlighted-code.tsx) 原来导入 CMS 编辑器内部样式，公开页面因此依赖后台编辑实现。

公共阅读排版与语法高亮已进入设计系统的显式按需入口 `styles/content/content.styles.scss`、`styles/content/code-highlighting.styles.scss`。高亮配色由相邻 `code-highlighting.tokens.scss` 共享，图片节点样式由 `design-system/editor/nodes/image-node/` 拥有。编辑器和阅读器各自按需消费。

[ContentBody](../../packages/saas-server/src/modules/content/render-body.tsx) 已通过 `packages/saas-server/src/modules/content/rendering/` 暴露正文渲染，这是现有模块的明确展示入口。HTML 子组件已收入该入口的实现范围。下层 lib 不得改为导入 `app/**/_components`。

### 后台布局与样式

[admin-page.layout.tsx](<../../packages/saas-admin/src/features/_layouts/admin-page.layout.tsx>) 是页面区域结构；[admin-console.layout.tsx](<../../packages/saas-admin/src/features/_layouts/admin-console.layout.tsx>) 是后台框架布局。它们不因后台页面多就成为全站设计原语。

原 `packages/ui/src/styles/admin/page.scss` 与 `console.css` 中的后台页宽度、区域和导航几何已随布局进入 `D/_layouts/admin-page.styles.scss`、`admin-console.styles.css`。共享设计值和 Ant Design 主题适配仍由设计系统维护，不随业务布局复制。

## 5. 命名与样式约定

这些约定应用于本轮迁移，并由通用组件入口说明后续归属；不要求一次重命名所有正常文件。

| 职责 | 文件命名 | 边界 |
| --- | --- | --- |
| 框架路由入口 | `page.tsx`、`layout.tsx`、`loading.tsx`、`error.tsx` 等 | 保留 App Router 的保留名称、props 与生命周期 |
| 普通空间布局 | `_layouts/<subject>.layout.tsx` | 接收 children/named slots，负责区域、响应式、滚动；不自行加载业务实体或导入业务区块 |
| 场景装配外壳 | `<subject>-shell.tsx` | 组合具体导航、工具、布局和 providers；不能仅改名为 layout 来掩盖装配职责 |
| 独立客户端工作区视图 | `<subject>-screen.tsx` 或现有 screen 名称 | 沿用 CMS 工作区既有模式；普通页面不额外套一个 screen |
| 业务操作与表面 | `create-team-form.tsx`、`invite-member-dialog.tsx`、`credential-ledger.tsx` | 名称直接表达任务或表面；`modal`/`dialog` 按实际组件统一，不做与行为无关的大改名 |
| Context 边界 | `<subject>.provider.tsx` | 名称应对应实际提供的上下文，不使用含义不明的 `providers.tsx` |
| 需要显式区分的客户端入口 | `<subject>.client.tsx` | 与现有约定一致；不为每个 `use client` 文件添加后缀 |
| 组件局部规则 | `<subject>.styles.css` / `.scss` | 与组件或布局放在一起；沿用既有 CSS/Sass 工具 |
| 需要 CSS Modules 隔离的局部规则 | `<subject>.module.css` / `.scss` | 仅有实际隔离需要时采用，不要求整仓切换；TipTap 全局选择器另保留显式入口 |
| 局部视觉数值 | `<subject>.tokens.css` / `.scss` | 用有含义的局部变量；不把单页尺寸提升为全局 token |
| 全站主题 | 现有 `*.theme.css` | 同一套语义角色的风格值，与 light/dark 独立 |
| 测试、示例和数据 | `<subject>.test.tsx`、`.stories.tsx`、`.fixture.ts` | 随组件 owner 移动；已有 scenarios 组保留 |

统一 lowercase-with-dashes，不再新增 `NavFooterLayout.tsx` 这种文件名。组件导出仍用 PascalCase；普通模块使用具名导出，框架要求的 default export 保持不变。不新增泛用 `components.tsx`、`utils.tsx`、`xxx.component.tsx` 或无职责的 `index.ts`。小型私有子组件可以与父组件同文件，不为每个概念机械拆文件。

`xxx.layout.tsx` 与框架的 `layout.tsx` 必须区分：前者是普通 React 结构组件，后者由 App Router 持续挂载并可能承担会话、重定向和根 document 决策。整理时保留唯一 `[locale]/layout.tsx` 和既有 `force-dynamic`，不改变服务端/客户端边界。

样式遵循“共享值集中、局部规则就近、重资源按需”：

- `apps/starter/host/src/app/globals.css` 继续只做入口组合；全站 token、theme、基础规则仍由设计系统维护。
- 页面和布局的独有排版随 owner 移动，不因多个同域页面复用而放进全站 styles。
- 通用内容样式通过显式入口供阅读器与编辑器复用；后台与编辑器资源继续按需加载。
- 类名表达用途和状态，规则引用语义 token。Sass 构建期断点与 CSS 运行时变量分别维护；不新增内联静态样式或任意值来完成迁移。
- 移动样式时检查 Sass 相对 `@use`、CSS `url()`、选择器作用域和重复加载；仅仅修改 TS import 不足以完成迁移。

## 6. 依赖与实施顺序

```mermaid
flowchart TD
  Entry[App Router 服务端入口 / 客户端工作区入口] --> Local[所属页面或共同路由的业务组件]
  Entry --> Runtime[根级 runtime 与场景 shell]
  Local --> Shared[packages/saas-client/src/components 通用组合]
  Local --> Layout[所属 _layouts]
  Local --> Domain[既有领域公开能力 / generated Actions]
  Local --> Foundation[design-system]
  Runtime --> Shared
  Runtime --> Foundation
  Layout --> Foundation
  Shared --> Foundation
  Reading[lib/content/rendering 显式展示入口] --> Foundation
```

图中是允许的依赖方向，不是全仓 import 图。布局通过 slots 获得业务内容，调用者组装业务组件；通用组件、设计系统与纯布局不反向导入页面或模块私有实现。跨路由复用从共同 owner 的明确能力入口消费，避免一个页面导入另一个页面的私有组件。只有真正的消费边界才需要小型公开入口，不给每个分组自动创建 barrel。

本轮按三类职责实施：

1. **先处理跨边界依赖**：分离公共阅读/高亮样式、明确 ContentBody 的组件归属、把主题与其他运行时能力的组合显式化。这批需要行为验证。
2. **迁移明确的页面与模块所有权**：首页、定价、changelog、团队、后台与 CMS；处理 API key 和 MCP 指引的共同拥有者；同步迁移测试、场景和本地资源。
3. **收拢通用组件并固定约定**：根目录只保留四项通用组合，统一布局命名与业务样式位置，随后用已有 import-boundary 治理机制约束已确定的边界。

迁移必须一并核对的既有引用：

- 组件的静态与动态 import、测试 `vi.mock` 字符串、浏览器测试自己的 config 和相对路径。
- CMS editor 的 `.xmeta.yaml` 与生成索引：先修改源元数据，并更新 `tools/design-system/components/catalog.mjs` 中硬编码的 `ownedRoots`，再运行现有 `pnpm design-system:guides`；不要手改生成的 AGENTS。
- `tools/design-system/components/migrate.mjs` 的旧 CMS 路径，避免以后运行工具重新创建旧目录。
- `.oxlintrc.json` 的 stories 提醒范围已补充 `apps/starter/host/src/app/**/_components/**/*.tsx` 与 `_layouts/**/*.tsx`，继续覆盖迁移后的业务组件。`.storybook/main.ts` 扫描 `src/**/*.stories.*`，页面内 stories 沿用现有配置。
- 样式债务清单、Shadcn 写入路径、相关 README 与文档链接。`components.json` 当前已经把 `ui` 指向设计系统，不应退回 `packages/saas-client/src/components/ui`；CLI 对分类子目录的发现能力应单独核对，不能把空的 CLI installed 列表理解为组件不存在。

实施验收使用真实改动场景：增加一个定价区块只需进入 pricing；修改团队邀请只需进入团队详情；调整后台页宽只需进入 admin layout；添加通用复制交互从 `packages/saas-client/src/components/copy-to-clipboard-button.tsx` 找到能力。基础组件不得因此加载业务 Actions 或编辑器资源。

后续修改按根 AGENTS 选择 lint、typecheck、unit；涉及路由、RSC、server actions 或布局边界时加 Vinext 与 E2E（后者自带 build），SQL/绑定等相关改动再加 integration。浏览器与 Storybook 场景随所属功能验证，实际结果由实施任务记录。

## 7. 实施与验证记录

- 已确定本轮采用更严格的局部归属：全局组件由初稿 11 项收紧为 4 项。
- 已迁移 151 个文件，包含组件、测试、场景、隐藏元数据、两份 layout 和两份 admin 样式；同步更新 256 份引用文件。CMS 图片扩展由前后端共享，放在 CMS rendering 模块；其通用样式放在 design-system editor nodes。
- 已完成：局部组件迁移、公共内容样式解耦、主题与导航进度/会话反馈装配分离、生成索引和规则路径更新。保留共享工作区已有的邮箱反馈 lazy/Suspense 与延迟 HTTP client import。
- 同一条既有原语依赖规则已扩展至 `packages/saas-client/src/components`，拒绝通用组合导入页面、业务 Actions/service/state；页面组件不受该原语限制。
- xmv 预检未修改文件，因字面 `[locale]`、缺失现有 next-env 和资源解析限制未通过；按精确表迁移并保留覆盖检查。工具反馈见 `tools/.inbox/components-xmv.feedback.md`。
- 类型、Vinext、生产构建、聚焦单元、样式、组件索引和文档治理检查已完成；首页 Storybook 24/24、API key desktop/mobile 34 项分轮通过，公开五文件 64 项中 63 项分轮通过。剩余文档搜索失败来自当前数据库迁移链缺少 FTS 表，完整 lint/unit 与共享审计也保留整仓问题；准确范围与原始失败见[实施任务](../../.controller/engineering-governance/tasks/component-structure.md)。

分析阶段的 Fallow audit 曾报告当前共享工作区的 dead code 586 项、complexity 648 项、duplication 101 组、diff risk 42 项；该结果保留为背景，不是本轮实施后的验证结果。共享工作区已有大量并行任务变更，实施验证须区分本次引入问题与其他现有失败。
