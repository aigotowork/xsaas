---
schema: document
description: 实际依赖层次、直接导入约束和后续公开模块边界的治理设计
---

# 架构治理

> [文档地图](../README.md) · [领域入口](README.md)

本主题属于[工程治理](README.md)，首轮变更见[提案](../../.controller/engineering-governance/proposal.md)及[架构任务](../../.controller/engineering-governance/tasks/architecture.md)，基础组件边界见[后续提案](../../.controller/engineering-governance/proposal-depth.md)与[模块边界任务](../../.controller/engineering-governance/tasks/module-boundaries.md)。原生 operation、schema 和 service 声明继续拥有精确契约；本页记录依赖方向与静态检查的能力边界。

## 实际模块关系

下图表示多应用工作区的职责与依赖方向。客户端经生成的 HTTP 投影调用服务，框架调用者仍可使用同源契约派生的 Actions；静态 import 检查不证明运行时授权或业务行为。

```mermaid
flowchart TD
  App["apps / 产品组合根"] --> Host["Vinext 与 Cloudflare 适配"]
  App --> Core["共享领域 services / repositories"]
  App --> Browser["产品与 Admin React SPA"]
  Browser --> HTTP["生成 browser client / 私有 cookie HTTP"]
  HTTP --> Transport["同一 procedure 与请求准入"]
  Transport --> Core
  Contract["唯一操作契约"] --> HTTP
  Contract --> Action["宿主 Actions"]
  Contract --> Machine["public/admin API / MCP / SDK"]
  Browser --> Primitive["UI 与翻译运行时"]
  App -. "显式目标绑定纯输入" .-> Projection["@xsaas/app 组合投影"]
```

核对依据为 [API/MCP 模块表](../api/internals.md)、[publicOperation](../../packages/saas-server/src/contracts/public-operation.ts)、[adminOperation](../../packages/saas-server/src/contracts/admin-operation.ts)、[teams 声明](../../packages/saas-server/src/contracts/public/teams.ts)、[OpenAPI 构建投影](../../packages/saas-server/src/contracts/openapi.ts)与 [auth service](../../packages/saas-vinext/src/utils/auth.ts)。文档生成器会加载服务端错误目录等构建能力，不能因位于 contracts 根目录就归为纯 operation。public/admin 保留独立 bearer 契约与守卫，私有 browser HTTP 不进入机器 API 文档。

lib 和 utils 同时含纯选择器、数据读取与服务编排，不能把整个目录判为浏览器安全或全部禁止。平台角色由 [roles](../../packages/saas-server/src/modules/identity/policy/roles.ts)拥有，CMS 状态与导航由 [CMS model](../../packages/saas-server/src/modules/cms/model/index.ts)拥有；核心层不再通过 App Router 目录获取共享词汇。

## 统一覆盖约定

实现入口为 [architecture/index.js](../../tools/lint/oxlint/architecture/index.js)，共享语法处理及直接目标读取在 [import-boundaries.js](../../tools/lint/oxlint/architecture/import-boundaries.js)。根插件直接组合该入口的 `rules`，独立 CLI 也消费同一 plugin；规则的具名原生导出位于各自实现文件，不再经 index 重复导出。根配置和 package 注册由主控负责；同目录 [oxlint.config.json](../../tools/lint/oxlint/architecture/oxlint.config.json)只启用原有四条规则；[modules/oxlint.config.json](../../tools/lint/oxlint/architecture/modules/oxlint.config.json)启用已选领域公共模块与 Repo 分层规则。两者均为聚焦复现入口，根配置是否已接收由集成任务记录。

| 形式 | 实际支持 |
| --- | --- |
| Alias | 识别原生 source package 与所选应用投影；具体包映射消费工作区声明，历史 `@/` fixture 仍按其测试上下文处理 |
| Relative | 归一化 `./`、`../` 和中间 `..`；直接目标支持 TS/JS 常用扩展、目录 index、含点文件名及显式 .js 到现存 TS 源的候选匹配 |
| Re-export | named、星号、type-only 都建立当前文件到 source 的一条边；不会沿 barrel 继续追踪 |
| Type-only | 识别整条 import/export type、逐项 type、type query `import("...")` 及 import-equals；core 与基础组件的领域路径规则仍约束类型耦合，operation/client 忽略已擦除类型边 |
| 动态 import | 识别字符串和无插值 template literal；计算表达式/带插值 template 不建立边 |
| CommonJS | 支持 TS `import x = require("...")`；普通 `require(...)` 和 module.exports 不在本轮覆盖 |
| 文件标记 | 用已安装 TypeScript AST 解析直接目标的副作用 `import "server-only"` 与模块 directive prologue；注释/字符串诱饵不算标记 |

直接目标解析是候选文件查找，不是 TypeScript/Vite 完整 resolver；不验证 unresolved import、package exports、symlink 实际身份、query 后缀、目标导出集合或传递依赖。已识别资产扩展跳过源码解析。同一 CLI 进程以文件路径和完整源码文本复用 AST 标记结果，文件内容改变则重读重算；解析 lease 随即释放，不写持久缓存、摘要或校验清单。文本不含任一标记且没有字符串转义时可直接排除标记；有转义仍用 AST 解码验证，CLI fixture 固定了 escaped server-only 的反例。

角色判断先确定实际候选文件，再由同一 `sourceLocation` 投影其所属包和逻辑层。`notifications/repository.ts` 是领域的失败适配器，`notifications/repository/` 才是持久化模块；扩展名省略时不能先把同名文件当成目录。领域 `schemas`、存储声明及纯 model/policy 保持自己的职责；`runtime/storage` 中 schema/common-columns 与 query 入口分别治理。Tooling 的 `application/context` 属于工程目标选择，UI 的 `lib` 属于展示辅助，两者都不因目录拼写被归为产品 service；真实产品装配、私有 Repo/query 和 UI 到业务层的反向依赖仍拒绝。公共入口规则消费同一层级投影，具体边界以原生规则和成对正反例为准。

core、operation、Repo 与基础组件规则排除 tests、__tests__、fixtures、__fixtures__ 路径及 .test/.spec/.fixture 源码文件，因为它们需要从测试驱动上层入口或直接构造隔离数据库。后缀必须紧邻源码扩展名；service-fixture.ts、service.fixture.worker.ts 等近似名称仍检查。这个命名识别不证明消费者仅为测试，不得给生产服务改后缀来规避边界；client 规则仍检查明确声明 use-client 的测试夹具。禁用注释仍由 Oxlint 自己解释，不另建项目白名单。

## project/workspace-boundaries

- 原因：应用选择完整共享能力，源码归属与执行环境应在目录迁移后继续成立；不能通过跨包 import 将产品、Next 或 Worker 实现带回纯 React。
- 原理：[workspace-boundaries.js](../../tools/lint/oxlint/architecture/workspace-boundaries.js) 对 apps/packages 的直接 AST import、re-export 与字面量动态 import 检查源码拥有者、包和运行环境。根 Oxlint 配置启用 `project/workspace-boundaries`。
- 覆盖：共享包不能导入具体 `apps/<id>` 源码；浏览器包及应用 client/admin 不能运行时加载 Next、Node、Worker、框架适配或服务实现；UI 通过数据与回调消费功能，不导入业务 feature/service 客户端。已擦除类型边不会误判为浏览器运行时 I/O，但仍表达拥有权。
- 显式输入：`@xsaas/app/*` 是 [应用上下文](../../packages/tooling/src/application/context.mjs)绑定到所选产品的组合投影，不是默认 starter 路径。纯配置、生成的 i18n/browser 声明可作为已声明输入；server-only 目录与组合投影只进入服务端。共享包不得借此导入 host 页面、任意产品功能、秘密配置或浏览器中的 generated Actions。精确允许入口由原生规则拥有，UI 仍不读取产品配置。
- 例外：没有逐文件迁移豁免；规则只接受已声明的纯输入与擦除类型边界，测试角色也不授权 UI 场景直接获取产品配置或业务 schema。产品场景应由其消费方拥有。
- 限制：直接边规则不证明传递闭包、函数运行行为或授权。新增跨应用/browser 图回归由 [application-composition tests](../../tests/unit/browser-composition.test.mjs)覆盖；真实 cookie admission、路由、D1 与业务旅程保留各自集成测试。
- 修复：把通用规则放到领域拥有者，应用事实由选中目标提供，框架行为移到宿主适配；浏览器调用同一契约生成的 HTTP client。不要复制操作、建立旁路注册表或添加逐文件转发层。
- 验证：单元 fixtures 覆盖合法共享入口、具体应用反向依赖、UI 业务耦合及 browser 环境边界。规则存在与测试已编写不代表已经通过；检查范围按根 [AGENTS](../../AGENTS.md#check-scope-and-ownership) 选择。
- 移除：仅当等价包边界/依赖分析完整覆盖这些行为时替换；不得为目录迁移关闭检查或减少发现范围。

## project/no-app-imports-in-core

- 原因：领域服务、schema 与持久化不应反向依赖应用组装、页面、layout 或 route action，否则同一服务无法稳定供 API、MCP 与 App Router 复用。把组装移到 `src/application` 不改变依赖方向。
- 原理：对非测试源码投影出的 lib、repo、utils、db、schemas、contracts 及 UI lib 核心角色检查直接 import/re-export，拒绝 App Router 与产品 application 装配。包与实际候选归属由同一投影拥有；Tooling 自身的目标选择上下文不属于产品装配。
- 覆盖：共享语法表中所有可确定的边，包括 type-only、type query、动态 literal 和 import-equals；alias/relative 不能绕过方向检查。
- 限制：只约束领域核心的直接回引和已声明 Web 组合边之外的直接依赖；不证明间接回引、循环、业务职责内聚或其他目录的层次正确。
- 修复：将共用类型、常量或行为放到实际领域的核心模块，由页面和其他调用方共同消费；默认依赖选择与实例组装留在 application。不要为消除一条 import 强造 service/repository 层。
- 例外：测试可导入被测入口；既有 Web 角色的精确组合边由原生 `WEB_COMPOSITION_TARGETS` 集合拥有，不豁免目录、相似文件名、其他装配目标或任何 App Router 实现。Vinext `utils/auth.ts` 的旧 auth/session 组合目标已收敛为唯一 `composition/identity/current-session` 读取入口，不允许完整 auth 或 lifecycle 装配。当前通用 Action 通过所选应用显式注入操作上下文，默认框架组合位于独立适配模块，不把默认产品装配放回核心契约入口。
- 验证：真实 CLI fixtures 覆盖 alias、relative、normalized path、App/application 根、typed re-export、type query、动态导入、合法核心词汇、已退役的 app/enums 拒绝和被测 action 入口；application 消费领域入口合法，领域反向依赖拒绝，`application/enums` 不继承例外，相似前缀仍合法。历史源码扫描与本次聚焦命令分别见下方证据。源码 fixture 同时断言精确合法 Web 组合边不额外报告、同文件新增 App/其他 application 依赖及邻近文件仍拒绝；本轮尚待集成方执行，不追加通过声称。
- 移除：只有等价或更强的成熟依赖检查已覆盖这些边时才能移除；共享词汇已迁出 App，该入口例外已移除。

具名导出为 `noAppImportsInCoreRule`，建议级别 `error`。违规示例是 lib 导入 `@xsaas/app/host/src/app/[locale]/.../page`；正确方向是页面导入拥有者的核心函数。纯类型同样表达所有权，因此不会因 import type 放行。

## project/no-runtime-imports-in-contracts

- 原因：operation 定义需要供文档、SDK/CLI 生成与服务绑定共同读取，直接装载数据库、请求上下文或服务运行时会破坏这个共享边界。
- 原理：约束 contracts/public、contracts/admin、contracts/browser、contracts/authentication 与 public/admin/browser-operation helper 的运行时边；拒绝已知 Node I/O 模块、cloudflare:、next/headers/server/cache、server-only、服务端 transport 包、db/actions/mcp、API handler/operation 入口及直接带服务端标记的本地目标。
- 覆盖：共享语法表的静态/re-export/动态可确定边；named import 混入任一运行时值仍会检查，空 import/export 不会被当成类型擦除。
- 限制：不是纯函数分析；不会发现全局 fetch、process.env、自定义第三方 I/O、未标记服务或通过 schema/barrel 间接引入的 I/O。不把 OpenAPI 构建生成器等根目录文件归为 operation 声明。
- 修复：operation 保留 schema、policy 与纯 metadata，运行时绑定调用原生领域 capability 并放在 API adapter 或 actions/operations；具体实现由 application 组合；只需类型时使用 import type。
- 例外：允许纯 schemas、validation 与 OpenAPI 静态 metadata；类型依赖可指向服务端定义但须擦除。Node path 等纯计算能力不会仅因 node: 前缀被当作 I/O。
- 验证：CLI fixtures 覆盖直接 server-only、数据库、API handler、request API、I/O、transport、operation helper、混合值/类型与合法 metadata/type-only；构建生成器合法样例固定了角色边界。
- 移除：若原生契约工具或成熟依赖规则已覆盖相同运行时约束，才能替换；扩大为 purity 或完整依赖保证前必须补独立证据，不能改名声称已做到。

具名导出为 `noRuntimeImportsInContractsRule`，建议级别 `error`。当前纯声明确实导入 `@xsaas/saas-server/runtime/http/openapi/definition.ts` 的 API_TAGS，该模块是静态 metadata；没有禁止整个 api 目录。相反，`@orpc/server`、Hono runtime、API operation guard 与 routes 属于服务端绑定。

## project/no-server-capabilities-in-client

- 原因：明确的浏览器入口不能直接装载绑定、Node 内建能力、请求 API 或 server-only 模块，否则浏览器构建和服务端数据边界依赖运行时偶然性。
- 原理：只在 directive prologue 含 use-client 的 src 源文件检查运行时边；拒绝 Node 内建模块、cloudflare:、请求 API、server-only 包与直接含副作用 server-only 标记的本地目标。
- 覆盖：alias/relative、实际扩展、.js→TS 候选、index、含点文件名、re-export 与动态 literal；用真实 AST 判断服务端标记，避免注释/字符串误报。
- 限制：不传播 client/server 属性，也不跟踪间接 barrel、普通 require、计算动态 import 或任意第三方包；不验证 server action 的所有导出是否符合框架约束，不能替代 Vinext 构建。
- 修复：在服务端读取并传递可序列化数据，或调用声明 use-server 的框架 action；纯类型使用 import type。
- 例外：允许直接目标具有模块级 use-server 的 action，即使同时 import server-only；这是框架允许的远程调用边界。仅含函数体内 directive 或字符串诱饵不享受模块级例外。
- 验证：CLI fixtures 验证 server-only 直接导入、type-only 擦除、真实 use-server+server-only、伪标记、晚出现的 use-client、JS/TS/TSX 与扩展解析；间接 bridge 和计算动态 import 明确作为已知盲点接受。
- 移除：仅当框架或依赖工具提供同等快速且覆盖这些直接边的诊断时替换；需要传递 server-only 保证时应引入依赖图设计，不能通过扩大目录禁令假装完成。

具名导出为 `noServerCapabilitiesInClientRule`，建议级别 `error`。例如直接导入带 server-only 的 auth service 会报错，导入模块级 use-server action 可通过。本轮没有把整个 lib 或 actions 目录作为浏览器禁区。

## project/no-domain-imports-in-design-system

- 原因：共享展示组件提供领域独立的控件、表面与组合槽；直接读取团队、会话、数据库或 action 会让复用组件承担产品流程与权限决策。
- 原理：对 `packages/ui/src/components/` 与 `packages/saas-client/src/components/` 非测试源码的直接边，拒绝 `app`、`application`、`actions`、`api`、`mcp`、`db`、`contracts`、`state`、`lib` 树。仅保留 `lib/utils` 与 `lib/validation-messages` 两个已核对的通用展示入口；另对运行时边拒绝共享处理器识别的 Node I/O、Cloudflare、请求 API、server-only 以及直接标记 server-only/use-server 的本地模块。
- 覆盖：共享语法表中所有可确定的 alias/relative、re-export、type query、literal 动态 import 与 import-equals。已知领域路径即使是 type-only 也报错；扩展与 `..` 归一化不能绕过检查。服务端标记检查不要求当前组件含 use-client。
- 限制：只有直接边，不追踪 barrel、回调行为或全局 fetch，不是完整的领域独立性证明。`utils`、`hooks`、`i18n` 等共享目录没有整体判为纯函数；其未标记业务依赖、其他 alias、外部 SDK、计算动态 import 与普通 require 仍是盲点。其他共享目录的已擦除类型可通过；不推断其领域归属。范围不含 design-system 的 editor/assets/styles，页面业务组件应放在 `app/**/_components/`，不在该规则范围。
- 修复：调用方读取领域数据、决定路由与权限，并传入展示值、标签、组合内容与回调。领域类型需要的结构可用真实展示 props 表达；不要复制领域业务规则或为消除 import 强造接口层。
- 例外：允许真实设计系统组件与 assets、公共样式、通用 hooks/utils、本地化及 React/Base UI 等展示依赖；React 局部交互状态仍合法。两个 lib 入口分别组合 className 和解码翻译消息，不是存量违规白名单；入口只匹配模块本身，`lib/utils-other`、`lib/utils/private`、`lib/utils/index` 均不享受例外。测试按共享语法约定排除。
- 验证：真实 Oxlint CLI fixtures 覆盖领域层、纯类型、直接标记、合法展示入口、lookalike、显式扩展与已知盲点，并单独验证合法样例退出 0；组件源码扫描结果与命令见下方本轮证据。
- 移除：只有成熟依赖检查或模块/package 契约提供相同直接边与合法入口约束后才能替换。通用 helper 迁移时同步收紧旧入口；需要传递保证时采用依赖图设计，不能扩大一份豁免表声称完成。

实现 [no-domain-imports-in-design-system.js](../../tools/lint/oxlint/architecture/no-domain-imports-in-design-system.js) 具名导出 `noDomainImportsInDesignSystemRule`，建议级别 `error`。独立 plugin 的 `rules` 提供同名 project ID，根插件组合该集合。允许入口依据是 [components 原生职责](../../packages/ui/src/components/AGENTS.md)、[shadcn aliases](../../components.json)、[className 工具](../../packages/ui/src/lib/utils.ts)和[翻译消息工具](../../packages/saas-server/src/contracts/validation-messages.ts)。产品或业务词汇由调用者消费后通过 props 传入共享展示组件。

组件结构治理将同一规则扩展到 `packages/saas-client/src/components/` 的通用组合：它们和设计系统基础组件一样，不得直接依赖 App Router、Actions、业务 service 或 state。日期等通用 utils 与 i18n 继续允许。真实 CLI fixtures 同时覆盖通用组件的拒绝与合法依赖；仅检查直接边，不证明传递依赖安全。页面所属组件位于 `app/**/_components/`，不受“无业务依赖”的原语约束。详见 [组件结构](component-structure.md)。

## 公开入口、依赖倒置与命名的后续边界

公开入口与跨模块约束依据[模块设计](module-design.md)收敛：用户明确逻辑模块统一 index 且只导入/导出，contracts 拥有接口/公共协议值，按需工厂和应用组合；页面/浏览器组件与应用 API 使用原生语义结构。Notifications 推荐保持一个模块，以 contracts 分组和语义文件表达职责，不按 inbox/admin 等角色机械拆模块。复杂度 warning 与渐进拆分有独立指导；本轮已落下述 Notifications 单模块试点，未将三类文件检查应用到整个 lib；原有四条规则的传递依赖支持不因此扩大。

| 边界 | 当前原生契约 | 演进条件 |
| --- | --- | --- |
| 同进程领域协作 | lib 下现有具名函数、领域类型、纯选择器与必要 I/O 调用方 | 先由 contracts 声明提供/所需能力，index 仅聚合公开内容；确需实例时工厂接收依赖，由应用组装，纯函数直接调用；需要隔离具体机制时使用消费方 port |
| 跨进程 REST/MCP | contracts → OpenAPI → SDK/CLI、MCP 推导 | 以协议的输入、输出、错误及权限语义为公开契约；consumer 使用生成 SDK，不能拿同进程 TypeScript interface 当作远程协议 |
| 领域私有组织 | 同领域子目录、局部 helper 和实现细节 | 先确认真实消费关系，再约束跨域 deep import；私有分组不必各建 index、service、repository 或 interfaces 目录 |

命名先描述业务主体与职责；contracts/schema/adapter 等后缀仅用于已有实际角色，具体见[语义文件与渐进结构](module-design/progressive-structure.md)。下一阶段选有真实跨域消费者的模块，记录公开契约、私有实现、合法调用者、组合位置与真实扩展场景，再落实 import 检查。目录深度、文件数量与 interface 关键字不能证明封装或依赖倒置；逻辑模块使用目录隔离，当前不为此拆物理 package 或添加全仓命名报错。

本轮实测现装 [Oxlint unicorn/filename-case](https://oxc.rs/docs/guide/usage/linter/rules/unicorn/filename-case.html)：七文件 CLI probe 中 `BadName.ts` 报错；kebab basename、`.test.ts`、`.generated.ts`、`[locale]/(app)/page.tsx`、`[...path]/route.ts` 均通过。`CamelDirectory/good-name.ts` 也通过，说明它不检查目录名，不能代替仓库的目录命名约定。实际合法入口 `hooks/useMediaQuery.ts` 也说明文件名不能凭目录规则统一为 kebab-case。保留 Next 特殊目录/文件、动态路由、生成代码和测试命名；本轮没有新增命名门控、目录重排或自制目录扫描框架。

若验收开始要求循环路径、跨 barrel 的私有导入、传递 server-only、多个 tsconfig alias、package exports 或完整跨 package 可达性，应先评估成熟依赖图工具。后续[模块设计草案](module-design.md)已核对现有 Fallow 3.38.1 的 architecture/boundaries 配置接口，推荐先验证已有工具；不足再比较 [dependency-cruiser 官方规则参考](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md)及[解析选项参考](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md)。均需实测当前 TypeScript/Vinext 的 paths、类型边与动态 import 解析，区分文件图与领域模块图；未据此新增配置、安装工具或自行复制依赖图引擎。当前规则复用 [Oxlint 官方 JS 插件机制](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)与已安装 TS AST API。

## 应用组装层的方向检查

2026-11-02，Notifications 示例将默认组装迁入 `src/application`。本次只扩展上述两个既有方向规则：组装层消费领域入口合法，核心模块和基础组件反向依赖组装层拒绝；`src/application/enums` 不继承 `apps/starter/host/src/app/enums` 的唯一例外。应用层的 index 不纳入 Notifications 的纯聚合约束。

既有[真实 CLI 测试](../../tools/lint/oxlint/architecture/architecture.test.ts)补充12项场景，运行 `pnpm exec vitest run --config vitest.unit.config.ts tools/lint/oxlint/architecture/architecture.test.ts`，154/154通过，合法集合单独执行退出0。样例覆盖 alias、relative、type-only、type query、literal dynamic、目录根和正确依赖方向；`application-tools`、`apparel` 等相似前缀保持合法。两条规则与测试的独立 Oxlint correctness 检查退出0，临时样例由测试清理。

这是路径/直接边增量，没有新增规则、依赖、存量豁免或业务改动；原有142项结果作为历史记录保留。本轮 Notifications 的 API/组装代码仍由领域拥有者继续实现，未对其尚在变更的源码重复执行全量扫描或构建，最终检查须覆盖该轮稳定源码。

## 首轮聚焦证据与集成

2026-11-02 环境：Node 24.21.0、Oxlint/@oxlint/plugins 1.89.0、TypeScript 7.1.0-beta、Vitest 4.1.11。证据只覆盖本 slice，不宣称全仓 lint/build/E2E 或最终根注册已通过。

| 命令 | 实际结果 |
| --- | --- |
| `pnpm exec vitest run --config vitest.unit.config.ts tools/lint/oxlint/architecture/architecture.test.ts` | 71/71 通过；单次真实 Oxlint CLI 解析临时 TS/JS/TSX/CTS fixtures，无手造 AST；临时目录在 afterAll 中清理 |
| `pnpm exec oxlint --config tools/lint/oxlint/architecture/oxlint.config.json --disable-nested-config --threads=1 --format=json src` | 最终代码 2006 文件、三规则零诊断、24.79 秒；共享工作区有并行负载，不以单次时间宣称性能改进 |
| `pnpm exec oxlint --config tools/lint/oxlint/architecture/oxlint.config.json --disable-nested-config --no-ignore -D correctness tools/lint/oxlint/architecture` | 通过；仅本目录与内建 correctness，无全仓规则运行 |

初版把整个 contracts 树归为纯声明时，构建投影 openapi.ts 的三个 import 出现诊断；按真实职责将规则对象收敛为 operation 声明及 builder，并添加合法生成器 fixture。未改业务源码、未建立违规白名单、未降低任何既有规则级别。

根集成使用 architecture/index.js 的默认 plugin `rules` 集合，不从 index 重复导出规则；四条均建议 error。独立审计配置不是全仓 lint 配置，不应覆盖根规则。更广的仓库验收和规则说明自动覆盖由主控合并；首轮 slice 的 typecheck 与最终审计结果保留在原 Task。

### 基础组件边界证据（后续 slice）

2026-11-02，沿用上述版本；只执行所属聚焦检查，不执行整仓 lint/typecheck/unit/build/E2E/audit。生产源码只读，没有为得到零诊断添加 suppressions、存量文件清单或债务通行表。

| 命令 | 实际结果 |
| --- | --- |
| `pnpm exec vitest run --config vitest.unit.config.ts tools/lint/oxlint/architecture/architecture.test.ts` | 142/142 通过；同一真实 parser/plugin 检验拒绝与接受样例，合法样例另跑 CLI 并退出 0；不使用手造 AST |
| `pnpm exec oxlint --config tools/lint/oxlint/architecture/oxlint.config.json --disable-nested-config --no-ignore --threads=1 --format=json packages/ui/src/components` | 32 个真实源码文件、四规则零诊断、退出 0；不是全仓源码扫描或传递依赖认证 |
| `pnpm exec oxlint --config tools/lint/oxlint/architecture/oxlint.config.json --disable-nested-config --no-ignore -D correctness tools/lint/oxlint/architecture/*.js tools/lint/oxlint/architecture/architecture.test.ts` | 退出 0；只检查规则目录的固定实现/测试文件，避免读取正在清理的临时 fixtures |

八字段用既有 `checkRuleDocumentation` 显式检查本规则及说明机制，返回零诊断。源码中的 disable 注释也已检查：仅现有 `no-unused-module-exports` 组合槽声明，没有本边界规则或全局关闭。测试默认 10 秒 beforeAll 在共享负载下曾超时，之后将真实 CLI 测试与 hook 统一使用已有 CLI 的 30 秒超时，最终上述 142 项通过；不把超时运行计作通过。临时 CLI fixtures 和命名 probe 均已清理。

根配置的 error 注册与整仓门控由 genove 接收；组件文案与调用方迁移由 gov-copy 独立负责，不属于本 slice 的验证承诺。


## project/module-index-exports-only

- 原因：入口本地声明、实例化或副作用会隐藏公开集合并将模块装配混入聚合层。
- 原理：对配置选中的 index 的真实 Program 顶层节点，只允许具名 import、具名 re-export 和从已导入绑定具名导出；拒绝星号/namespace/default、本地声明、directive、调用和副作用 import。
- 覆盖：运行时与 type-only 入口聚合；Notifications 的具名函数、原有 publisher 实例和显式公开类型均通过。语法规则无 lib 全目录假设，由 override 选择实际模块。
- 限制：不验证被导出能力是否符合业务契约，不分析间接副作用、目标导出存在性或传递 server-only；具名 re-export 仍会装载实现。
- 修复：类型移到 contracts，行为/实例化/服务端标记留在真实实现，index 显式聚合。不要增加包装工厂伪装依赖注入。
- 例外：应用 API/root index、页面和组件不使用这条纯聚合约束；不是为现有违规增加白名单，而是不同的原生职责。选中模块内没有 server-only 副作用 import 例外。
- 验证：`modules/modules.test.ts` 使用真实 CLI 接受具名值/类型和小型纯工具入口，拒绝星号、声明、实例化、directive 和标记；`modules/server-boundary.test.ts` 用真实 Notifications 入口和已安装 Vinext validator 验证浏览器类型接受、运行时拒绝。
- 移除：成熟入口/包工具已提供等价语法约束及原生框架验证时替代；取消单模块试点不能被说成全仓职责约束已完成。

原生具名导出 `moduleIndexExportsOnlyRule` 位于 [modules/index-exports-only.js](../../tools/lint/oxlint/architecture/modules/index-exports-only.js)，architecture plugin ID 为 `module-index-exports-only`，建议 error；只对明确的 `packages/saas-server/src/modules/notifications/index.ts` override 启用。

## project/module-contracts-declarations-only

- 原因：同进程契约加载配置、身份、schema builder 或服务实现时，调用者无法独立理解/使用其声明，文件职责也会失真。
- 原理：检查真实顶层 AST；允许 interface/type、擦除的 type import/export，以及由 literal、数组、普通对象、数字正负号、as/satisfies 组成的 const 协议值。拒绝运行时 import/re-export、函数/方法/类/enum、可变或 ambient 值、getter/spread/计算属性、调用与运行时读取。
- 覆盖：公开输入/结果/client 和依赖协议的原生声明、类型查询、稳定对象/字面量协议集合；确定公共常量仍是运行时值，不伪称为类型擦除。
- 限制：只证明选定语法子集，不判断语义完整或协议值设计正确；不求值任意确定表达式或常量引用。Zod/schema builder 应留在既有 schema 文件，而不是放宽 contracts 以允许调用。
- 修复：把算法、schema 构建、复杂默认值与资源读取留在各自实现；contracts 使用已擦除类型复用原生 schema，不复制数据形状。简单固定协议值使用字面量 const。
- 例外：仅选中同进程模块 contracts；不把现有 `packages/saas-server/src/contracts/public` / admin 的 oRPC operation builder 当成本规则对象，它们由现有 transport-contract 边界规则负责。
- 验证：真实 CLI fixtures 接受 interface/type、整条和逐项 type import/export、literal 协议对象和 satisfies，拒绝混合值导入、配置/时间/随机/请求、schema 调用、类、ambient 函数与 getter 等；Notifications contracts 实际源码零诊断。
- 移除：已有契约工具提供等价声明职责检查时替代；扩大支持表达式必须同时补接受/拒绝证据，不通过宽泛 runtime 例外绕过职责。

具名导出 `moduleContractsDeclarationsOnlyRule` 位于 [modules/contracts-declarations-only.js](../../tools/lint/oxlint/architecture/modules/contracts-declarations-only.js)，plugin ID 为 `module-contracts-declarations-only`，建议 error；只对 `packages/saas-server/src/modules/notifications/contracts.ts` override 启用。

## project/module-public-entry-imports

- 原因：跨模块直接引用 contracts/私有实现，以及实现回引自己的 index，会使公开集合与实际依赖分离，并增加隐藏装载和循环耦合。
- 原理：配置接收模块目录 `modules`，复用 `sourceLocation`、`localImportPath`、`directModuleBoundary` 和 `importVisitor`；先解析实际目标，再以所属 source 根和逻辑角色选择最具体的已配置模块，允许 model/policy 等显式公共子模块。外部只能引用该模块的 index，内部直接引用自身 contracts/实现且不得引用自身 index；物理嵌套不把另一层的 storage/schema 声明变成 service/query 私有实现。
- 覆盖：当前 `@/` 与 relative 归一化、真实文件候选解析、显式 .ts/.js、type-only、re-export、type query、import-equals 和 literal 动态 import；目标模块目录的未知产品调用者同样检查，无调用者名单。Notifications 的外部类型消费已统一到 index，包括 DB 的擦除类型依赖。
- 限制：直接边而非依赖图；其他 alias、symlink 实际身份、query 后缀、计算 import、普通 require 和目标导出集合沿用共享 resolver 的限制。不能证明授权、可信 publisher 调用者、间接 server-only 或完整依赖倒置；不存在的目标仍由类型/构建检查处理。
- 修复：公开类型/能力经所属模块 index 显式导出，外部修改 import 来源；私有 helper 保持模块内直连，不为每个角色建独立子模块。
- 例外：测试可直接消费私有实现以验证真实存储/规则；与目标目录同名的实际 sibling 文件不是该目录模块，真实候选解析会区分。产品源码没有存量 deep-import 白名单。
- 验证：`modules/modules.test.ts` CLI 正反例覆盖上述可确定边、内部 contracts 合法/回引 index 拒绝、相似目录名和同名 sibling；对 src/tests 的三规则聚焦扫描 2,216 文件、零诊断。原有 142 项架构 fixtures 独立通过。
- 移除：成熟依赖工具能同时允许合法具名 barrel、拒绝私有直接边、约束内部回引并保持当前类型/alias 支持时替代；不能以配置存在声称已证明解析覆盖。

具名导出 `modulePublicEntryImportsRule` 位于 [modules/public-entry-imports.js](../../tools/lint/oxlint/architecture/modules/public-entry-imports.js)，plugin ID 为 `module-public-entry-imports`，建议 error。[根配置](../../.oxlintrc.json)持有当前真实包模块目录及入口/contracts override；诊断给出原生 `@xsaas/<package>/.../index.ts`。只扫描已知调用者无法证明未知消费者默认拒绝。扩展其他已设计模块需保持其 source 根与逻辑职责一致，不自动约束整个 lib。

### Notifications 公开模型与工具选择证据

本试点的原生[模块说明](../../packages/saas-server/src/modules/notifications/README.md)连接初始十个运行时公开值、输入/结果、可信前提、错误与实际实现；最新集合以原生index/contracts为准。保持一个模块：管理、个人收件、固定 Feedback publisher 和 maintenance 是能力组，不是四个子模块。函数签名使用 contracts 的原生输入/结果类型；公开错误码也由 contracts 拥有。数据库字段、权限、public/admin operation、翻译和发布/保留行为未修改。本Task初始增量将server-only保留在真实实现，根index只做具名聚合；本Task未新增工厂或承诺完整依赖注入。共享工作区另有Notifications实现线随后改为service/ports/runtime/adapters并新增工厂，最新运行时模型/README由genove协调该拥有者回写；不将其重构归为本Task的边界治理成果。

先实测已有 Fallow 3.38.1 `architecture --boundaries --no-cache --threads 1 --format json` 的独立 12 源文件项目，再选现有 Oxlint 直接边。探针使用真实 tsconfig paths、生产工具 parser 和已安装依赖链接，不使用手造 AST；未改根 Fallow 配置。

| Fallow 配置/输入 | 实际结果与判断 |
| --- | --- |
| entry 精确 zone 在 private 宽泛 zone 之前，external 覆盖 src/** | 拒绝五条 private 直接边，包含 alias/relative/type/re-export/literal dynamic；但合法 public named import 也被追到 service，产生第六条 `via_path: index.ts` 诊断，无法直接表达本次合法 barrel 边界 |
| external 的 allowTypeOnly 增加 private | 类型私有边被放行，6 → 5 条；该能力真实有效，但本次要求公开类型经 index，因此不能开启来掩盖耦合 |
| private 宽泛 zone 排在 entry 前面 | 合法 public import 的诊断目标变为 index，验证 first-match；不是入口已自动覆盖 |
| external 未分区，coverage 关闭 | 零边界诊断，退出 0；未分区调用者确实不受限制 |
| external 未分区，requireAllFiles 开启 | 8 个未匹配文件诊断，包括不可达 `src/unreached.ts`；默认覆盖约束有效但不能修复具名 barrel 的语义不合 |

因此本次没有新增 resolver/graph，也没有扩大 allow 列表把 private 实现全放开。Fallow 的规则包/其他成熟工具未来仍可独立评估；这份 probe 只排除了上表中的 zones/rules 直接接线，不能说 Fallow 所有能力均不适用。

### 试点聚焦验证与剩余边界

- `modules/modules.test.ts`：85 项真实 CLI 测试通过，合法集合另跑退出 0；原有 `architecture.test.ts` 142 项通过。
- Notifications rules、admin notification adapter、通知展示消费测试：12 项通过。只改 import 和原生类型签名，不新增运行时 I/O/SQL/身份行为。
- 三规则独立配置扫描 `src tests`：2,216 文件、零诊断；这是本模块直接边与职责审计，不是全仓 lint。
- `modules/server-boundary.test.ts`：使用独立临时 app 根初始化已安装 Vinext 1.3.0 validator，实际 Vite 8.3.5 浏览器打包遍历 Notifications index→实现；类型入口可擦除，运行时被真实实现的 server-only 标记拒绝。外部包保持 external，未加载根 Vite/Cloudflare 配置，不能替代完整 RSC/Worker build。
- 临时 fixture/probe、独立 cache 与 `/tmp/gov-module-zitire-*` 资源在完成后清理；根 error 接线、完整 lint/typecheck/unit/Vinext/build/E2E/fallow audit 由 genove 执行和记录。


### 公开签名与既有 unused-export 检查的兼容

首轮真实根配置聚焦 lint 暴露 14 个误报：Notifications 的公开输入/结果/client/page/错误类型虽然经 index 明确公开，但消费者只导入操作时没有额外 type import；旧规则只传播 import/re-export 使用，忽略签名与同文件嵌套类型。genove 已通过当前 Task 扩展授权修复 [no-unused-module-exports.js](../../tools/lint/oxlint/no-unused-module-exports.js)和其聚焦测试，不修改根配置或豁免目录。

扩展复用原生 TypeScript AST、既有模块 resolver、export record/edge 与 usage marker：从已使用的操作/类型声明跟踪显式签名类型、嵌套声明、泛型约束与原生 JSDoc link，传播到契约声明；再仅保留**同一已使用入口**内对应的纯类型 re-export。私有函数体/变量 initializer 不产生公开签名边，普通泛型参数会遮蔽同名顶层类型；named/local alias、链式与星号聚合复用既有 export 边。未引用的外部 barrel、孤立类型、仅在实现体用到的类型 re-export、共享已使用类型的无用 wrapper 和未使用运行时值仍拒绝。NotificationCommand 的原生 `@see` link 使其失败词汇成为明确可发现的公开契约，不虚构消费代码或更改响应形状。

多应用迁移另外暴露了具名消费穿过两层纯星号 barrel 时的遗漏：所选 DB schema 转发共享 schema，再转发 OAuth 存储类型。使用标记现在沿中间星号边继续传播同一名称，并保留每条边的 type/value 掩码与循环收敛；不把整个文件、无关名称或死导出声明为使用。新增多层、类型专用、循环及无消费者反例需要独立执行；不沿用历史通过数作为新实现证据。

这是既有语法分析的有界扩展，不是全 TypeScript checker 或全程序可达性：未推断返回/initializer 类型、全部 namespace/conditional/infer/mapped 绑定、外部分发消费者或非原生 JSDoc 文本；现有直接 import 即视为使用的策略不变，死函数中的 import 不会被本规则裁成死代码。Fallow/完整类型检查仍有独立职责，不能把这些类型标记称为全仓封装或死代码证明。

[no-unused-module-exports.test.ts](../../tools/lint/oxlint/no-unused-module-exports.test.ts) 25 项真实 CLI 正反例已通过，包括合法集合另跑退出0。既有规则的八字段说明仍由原 [rules.md](rules.md#projectno-unused-module-exports)拥有，本段补充本次实现原理/覆盖/限制；集成方应同步其“原理/覆盖/限制/验证”字段，避免旧文案继续声称只看直接 import。


最终同次聚焦回归：7个Vitest文件265/265通过（142既有架构 + 85模块CLI + 25unused-export + 1Vinext边界 + 12Notifications消费者）；真实根配置对所属25个源码文件检查117条规则，退出0、零诊断；规则实现/tests的独立correctness检查退出0。三规则说明八字段复核零诊断。临时Fallow/Vinext项目、fixture、独立cache和agent命名的/tmp文件已清理。根三个error注册已由genove接收；完整检查/最终审计状态仍以集成任务为准。


## project/repository-boundaries

- 原因：从通知试点推广到各已迁移领域，隔离 Service 策略、持久化意图与请求装配，避免只移动文件却继续让领域依赖 DB、Repo client 或请求身份。
- 原理：先解析实际候选，再按所属包与逻辑职责区分已迁移领域、schema、纯 model/policy、存储声明、Repo/query 与产品 application；与公共入口规则复用同一角色投影和 import visitor，检查类型与运行时依赖。声明中另拒绝 D1/ORM 资源类型及由具体工厂 ReturnType 推导接口。
- 覆盖：静态 import/re-export、type-only、TS import type、import-equals、literal 动态导入；选定角色中的计算 import 和普通 require 明确拒绝。领域仅消费 Repo 类型，Repo 消费纯 model/policy、明确的纯值入口及类型声明，application 可获取 DB 但不能导入表或 Drizzle。
- 限制：直接 AST 边不证明完整传递依赖；其他 alias、外部包内部行为及伪装成纯模块的间接 I/O 仍需类型、浏览器构建和代码审查。覆盖列表以原生 SERVICE_DOMAIN 与公开入口配置为准；已迁移领域、Repo 与 application 直接边已纳入规则，未完成路径不能因规则启用就宣称验收通过。
- 修复：将查询和映射放到 Repo，通过唯一 interface 注入 Service；将共享业务值放到纯 model/policy；请求身份解析与资源选择归 application。不要复制查询、规则或新增透传层来绕过诊断。
- 例外：测试及以 .fixture 源码后缀标记的测试夹具可以直接构造底层能力，不要求为了隔离数据库另建生产 Repo。Repo client 可使用 DB/Drizzle；server-only 标记可用于 Service 与 client。Service 的共享 schema 校验和稳定 ActionError 保持现有归属。
- 验证：[真实 CLI 场景](../../tools/lint/oxlint/architecture/repository-boundaries.test.ts) 覆盖越层、相对路径、类型泄漏、全局资源、混合 helper、计算加载及合法公共子模块；[Vinext probe](../../tools/lint/oxlint/architecture/modules/server-boundary.test.ts) 检查 Service/Repo 运行时的浏览器拒绝与纯类型擦除。试点证据由 [试点任务](../../.controller/engineering-governance/tasks/notification-repo.md) 保留，推广及定向检查由 [推广任务](../../.controller/engineering-governance/tasks/repository-rollout.md) 记录。
- 移除：成熟检查已提供相同源码角色、公共子模块、类型与运行时边界覆盖时替代；推广其他领域时先完成其契约与真实装配迁移，再扩大受控范围。
