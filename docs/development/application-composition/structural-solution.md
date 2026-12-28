---
schema: document
description: 从整体审查推导的应用装配、执行生命周期、第二应用与工程验证统一解决方案
---

# 结构性解决方案

> [架构目标](architecture.md) · [服务端与数据](server-and-data.md) · [客户端与 Admin](client-and-admin.md) · [实施与接收](migration-plan.md)

这是 XSAASR-1 的统一设计依据，承接[整体审查](../../../.controller/application-composition/xsaasr-1/systemic-review.md)。目标是让两个真实应用安全复用完整 SaaS 能力、独立开发并分别演进；通过数量和目录归位不替代这个结果。保留现有领域规则、唯一操作契约、显式应用选择、同份 React 双入口及单体 Worker，不另造插件容器或全局 service locator。本文保留目标合同及当时设计决定；实际支持和证据以[中央接收](../../../.controller/application-composition/xsaasr-1/central-verification.md)为准，不把历史“待实施”当当前阻塞。

## 当前支持与剩余设计问题（2026-11-12）

两应用的真实身份/租户/staff 业务、双入口、自有历史和独立消费已有接收证据；原生 Promise 归属问题已修正并复验。应用消费合同和固定候选的本地构建、封存及同产物运行也已接收，保留各自未启用条件和无远端部署的覆盖边界。准确进度由[当前总览](../../../.controller/application-composition/xsaasr-1/overview.md)拥有，不从下文历史设计语气恢复旧任务。

当前结构核对沿应用选择与装配、领域规则与数据历史、契约派生与真实消费者、同产物交付四条关系进行。已有能力复用适用证据；能力缺失、已证设计缺陷或维护负担都可支持改进任务，先说明与交付结果的关系。既有实现和局部通过不证明架构最优，具体替代方案须按真实场景比较。历史存储词汇与当前可售目录、正式 RPC 与可选 Action 包装仍分别建模，不为清理工具 finding 合并或删除领域能力。

2026-11-12 用户已确认[验收拆分](migration-plan.md#已确认的验收拆分2026-11-12)：本次产品迁移不再承诺自建 Fallow 全程序 Complete，工具另行接收。真实业务、授权、隔离、历史、原生契约、双入口和固定产物的保证保持。原仓库审计仍无 verdict，工具交付失配与实验限制如实保留。解释器和原型证明研究已停止，其内部未完成项不构成产品架构缺口或新的实施任务；工具来源与结果由[独立工具任务](../../../.controller/application-composition/xsaasr-1/tasks/selected-application-analysis.md)记录。

## 1. 三个贯通的合同

| 合同 | 目标 | 检查它的真实场景 |
| --- | --- | --- |
| 应用装配 | 应用拥有一份功能选择和扩展注册，所有表面与后台事件消费同一选择 | 一个应用注册改变，同时作用于产品、staff Admin、Team 席位或后台消费者；不会修改另一个应用 |
| 执行生命周期 | 共享的只有不可变图和无请求资源的获取；可变身份、流、session 与副作用由当前 invocation 拥有 | 冷启动重叠、身份变化、退出、取消、提交后失回包均保持真实授权及持久化语义 |
| 能力验收 | 一个用户任务的正确性、完成状态和成本各有明确观察对象 | 同一个业务对象贯穿 service、HTTP、产品/Admin、D1 历史和交付，不用 fixture 的局部正确代替真实协作 |

这三个合同相互约束。只有装配没有运行证明会产生空接口；只有局部运行修补会留下隐含产品选择；只有测试绿色无法证明未被测试的能力存在。

## 诊断能力的贯通接收（2026-11-09）

用户要求定位能力成为系统本身的能力。目标是从一次真实失败直接知道：哪个调用、在哪个责任边界、是否已经进入业务、原异常栈和最终响应是什么；首次模块取得与业务执行的耗时可区分。2026-11-09诊断设计时，历史500已定位到HTTP body admission而native归属机制未知。2026-11-10已复现同版本workerd优化Promise标签缺陷并回移上游修正，真实优化loader前后对照和完整Starter旅程通过，见[中央上游接收](../../../.controller/application-composition/xsaasr-1/central-verification.md#optimized-promise-ownership-upstream-cause-and-compatible-correction)。这不改变下方诊断合同；普通开发成功、纯JS缩减和一次setup失败都不能代替适用机制的判别。

本轮沿原“执行到界面完成”结果接收整个诊断链，不新建错误级任务或观测平台：

| 拥有者 | 所需保证 |
| --- | --- |
| 平台/现有observability | invocation内的服务端关联编号和有界结构日志；复用原withSpan/operation错误归类。日志不依赖采样，故障保留栈；普通请求不逐阶段刷屏。不得持有原生Request/body/DB/Response资源于全局，也不增通用状态注册表。 |
| Host/HTTP入口与加载分派 | 本地请求也能通过响应编号找到服务端事件；惰性图取得属于入口/分派阶段，可单独识别与计时。所选应用、operation/domain身份来自canonical声明。不能为观测读取/clone/buffer body或制造等待。 |
| HTTP准入、原生context/procedure与错误映射 | policy/body、身份授权、provider取得、native执行/错误投影有有限明确阶段。失败归原拥有者；保留原异常和拒绝语义，未知fault不伪装输入错误。相同失败不由每层重复记录。 |
| 浏览器adapter与错误边界 | 保留服务端关联编号至开发诊断，网络失败、取消、拒绝和render/loader错误有区别；不把用户数据、cookie、输入或client secret写日志。框架不同不意味着两套业务规则。 |
| 原生场景/接收工具 | 配置/构建/源码、setup身份、实际请求/响应/阶段及浏览器异常有同一可读回执。setup未通过即单独报告，不让其冒充目标失败或发空请求。使用现有本地生产模式入口与原Billing History输入做接收。 |

这是总体结果和最小建议，具体scope/字段/边界由原执行领域owner核实并可反证、简化，不把主控建议变成硬限制。可复用现有native能力时优先复用；确需新增invocation-only scalar scope应解释其与现有trace/HTTP operation scope的关系。高基数关联编号仅在响应/结构日志，不放span attribute；异常输出保留既有output-validation净化、预期拒绝/导航和取消语义。普通API问题响应不得泄露栈或payload。采样不足与本地无cf-ray不能阻断基本定位。

接收必须包含：两个并发独立请求不串编号/阶段；early loader及body/identity/provider/procedure失败可以区分；输出验证不泄露内容；取消不记服务故障；实际原生Worker正向场景可读取这些信息。500是否复现/修复另行按本次真实证据判断，不能由“日志写好了”推出。主控集中生成、检查和真实运行，保留用户4310预览及test listener、演示数据和其他冻结输入。

## 2. 应用装配：产品选择在应用，规则与机制在基座

```mermaid
flowchart TD
  A[选定应用的配置 / 注册 / schema] --> C[应用组合根]
  H[Host / HTTP / Worker 事件入口] --> I[当前 invocation 的资源与适配]
  C --> I
  I --> B[应用业务用例]
  I --> O[唯一 operation / procedure]
  B --> S[所需窄领域 service]
  O --> S
  S --> P[领域端口]
  I --> P
  C --> G[所选契约的生成投影]
  G --> U[同源 Product / staff Admin]
  U --> O
```

编译期的 `@xsaas/app` 继续指向一个明确应用。它可以定位纯配置、契约和应用组合输入；不能通过运行中改全局 alias 在请求间切换产品。资源、env、历史和产物由同一个 application context 定位。

| 责任 | 唯一拥有者 | 消费与变化方式 |
| --- | --- | --- |
| 业务规则、service/port、领域错误 | 共享领域或应用自己的领域 | 调用公开窄能力；不读别人的私有表，不回环内部 HTTP |
| 模块选择、业务资源/容量/meter 注册、配置与内容源 | `apps/<app>/config` 与 `server` 组合根 | 默认完整装配显式接收，所有 provider 引用这一份输入 |
| 实时授权、可信请求/响应能力、框架导航效果 | HTTP/Worker/Vinext 适配 | 安装当前调用的现有能力合同；通用服务不猜测环境 |
| 数据/供应商适配和资源 session | 平台适配与当前组合 | 工厂显式接收资源；仅在有效 invocation 内构造和复用 |
| UI 入口与功能贡献 | 应用 client/admin | 选择共享功能并增加应用业务；菜单不代替服务端授权 |

以 Billing 为先导落实这一边界：现有 `BillingAdapters`、`BillingAccess` 和领域工厂继续使用。将固定空注册改为应用拥有的输入，接入默认 customer、administration、Team invitation/seat、maintenance 等真实消费者；Starter 可以明确选择空注册，Example 也可不安装 Billing。不能只让新接口使用新注册、旧内部消费者继续调用固定组合。

默认框架适配仍可复用，但安装者是宿主组合。`RequestTransport` 已有的 header/cookie 能力由 Vinext 入口或 HTTP 入口明确安装；共享读取不再通过“scope 缺失”自行引入框架。框架 Actions、页面、认证回调和 cookie 多次变更都要作为消费者纳入迁移。Blog 的内容查找/路由事实由服务返回，notFound/redirect 由框架边界解释；纯内容消费者不被迫获得页面导航效果。

落地优先在现有包内修正函数参数、适配位置和消费者。没有真实变化需要，不新增大聚合对象、不批量移动全部模块、不强制业务使用 `createSaasServices`。

### 当前实施接收中的共同决定

前轮主控合并了双方设计与执行补充，并核对已安装 oRPC 声明、context/Actions renderer、实际作用域与效果消费者。下表保留当时共同合同；其当前实现和真实行为接收见中央证据，不能从历史设计表单独推断尚未实现或已经全部完成。

| 共同合同 | 维持的责任与接收边界 |
| --- | --- |
| `RequestTransport` | 保留 `getRequestHeaders`/`applyResponseHeaders` 两种窄能力；共享层不猜测 Vinext。宿主安装的作用域必须包围准入、provider、service 和完成回调的真实调用，不能只包围创建 context 或返回 JSX。RSC 只读环境仍保持 cookie 写入限制。 |
| 当前身份与实时授权 | 分开准入凭据、本次 cookie 状态和 live authority。原 `HttpOperationDependencies`、`OperationContext`、cookie-session scope、identity/Team 公开能力继续作为接缝，不新增全局身份或服务容器。移出框架的 session reader 保留禁止刷新、banned 拒绝、工作区归属及 bearer audience。请求去重只在原有只读作用域成立；不能把 POST 全部当只读，也不能缓存 mutation 后必须重读的权限。 |
| cookie 与响应效果 | HTTP 的多个独立 Set-Cookie、删除语义和后续 header 写后读继续保留；框架使用原生 mutable cookie store。更新后不能用首次准入的匿名/旧身份代替显式 fresh-cookie 读取。流和 cookie 回调都不能跨 invocation 保留。 |
| CMS 与完成效果 | `hasRequestTransport()` 当前只被 CMS composition 用作是否 `revalidatePath` 的判断。给 Actions 安装 transport 后这一判断将失效，因此必须同时改为宿主/HTTP/scheduler 显式选择已有 CMS effect 合同。领域 KV/CDN 失效仍由原领域执行，框架 `onSuccess` 与 SPA 查询完成继续各自负责；不能吞掉重复或缺失效果。 |
| 应用 Billing 注册 | 复用已有 `BillingAdapters` 与校验器，应用提供当前 invocation 可构造的输入，所有默认消费者选择同一来源。customer/Public、Actions/RPC、Admin dependencies/reads、Team invitation seats，以及 commerce/maintenance/background 的真实读取分别核对；没有消费某项注册的路径不能为凑统一而强迫构造全部服务。注册只保存定义或工厂，不保存 D1 session、用户或 Request。 |

具体源码依据是现有 `runtime/utils/http/request-transport.ts`、`runtime/http/runtime/operation-context.ts`、Vinext `actions/safe-action.ts`/`utils/page-action-result.ts`/`utils/auth.ts`，以及 `composition/{cms,teams,billing,scheduler}`。这些约束阻止入口局部正确但其他消费者失效；它们并未证明 native 所有权故障与上述职责有关。

共同签名及拥有者已明确：

- 浏览器 wrapper 采用已安装 `@orpc/client` 导出的 `Client<C, I, O, E>`、`ClientRest<C, I>` 和 `ClientContext`，完整转交原生调用元组，不复制 options 白名单。取消原因穿透，异步错误投影后再次核对取消；成功数据可为 undefined。读取 hook 必需 `key`、实际 `workspaceId: string | null` 及 `read({ signal })`，内部读取 locale，并按共享 session authority boundary/locale/workspace/query/completion revision 隔离投影；sessionRevision 留给会话获取竞态，不将未变更的被动检查当作业务失效。返回的安全 `scopeKey` 排除普通 completion revision；mutation 不自动取消或重放。执行负责人迁移所有现有调用；Example 消费同一接口。
- 身份读取采用 `HttpOperationDependencies.readCookieSession({ headers: Headers }): Promise<CookieSession | null>`。读取当前 mutable headers，不能为更新 cookie 新建/clone Request。authorize 的准入/quota promise 与 live cookie/session/成员守卫分开；只读 GET/HEAD 作用域可去重，POST 写后守卫必须重读。共享 header reader、框架薄适配和入口安装由执行负责人实现；应用负责人选择原生能力子组，不复制 reader 或授权规则。
- CMS 主工厂必需接收现有 `Pick<CmsDependencies, "revalidatePath">`。HTTP factory 明确无框架路径效果，Vinext factory 提供原生 revalidatePath，scheduler 直接使用既有 publishing/cache 窄能力。同一 canonical provider descriptor 增加可选 `serverActionFactory`，值为完整原生 provider reference，禁止递归覆盖；仅 Actions 投影替换 factory，HTTP/RPC 的默认 reference 保持。不得把原 factory 的 async/member/value/withOperation 标志隐式混进替代 reference。校验、imports、await/context expression、生成回归需一并使用同一选择逻辑，未选 CMS 不产生依赖。此必要单源字段由执行负责人实现，不增第二注册表；跨生成文件写入由主控排序。
- 应用 Billing provider 使用原生 BillingAdapters/BillingAccess/CommerceRuntime 及 customer/admin 工厂参数；应用 adapter 工厂接收当前 db/时钟，runtime 与相关 repo 使用同次用例明确取得的 session。一份选择贯通 customer、staff、Team、promotion、scheduler、webhook、pricing 及 sandbox；seats 另由 catalog/runtime 权益保证。应用负责人实现注册和所有消费者；执行负责人提供共享 live identity/Team 接缝，禁止 framework fallback 或内层再加载固定默认 Billing。
- Example 的真实密码登录/退出、Team 读取与 selection 采用 canonical 声明的可选择原生子组，Starter 完整 root 重新组合这些唯一声明。应用负责人拥有子组选择、未安装入口的真实关闭及 Admin contribution/messages/account links；执行负责人拥有请求作用域、读取取消和实时身份。两方不新增第二身份/服务容器；同文件遇到消费者重叠由主控一次合并，不能各自实现同一规则。

实施开始依赖：真实失败图先做一次有限观察，保留两新 isolate/十八目标读和 invalid-coverage 的接受边界；不得用同步模块标记推导不存在的求值期交错。观测源码先经主控审查，随后中央生成/构建/准备/执行并精确恢复。期间应用内的领域、repo、schema 声明、contract、双 UI 和真实测试可以独立实施；所有会改变 Starter 失败图的共享改造等待恢复，仍属两项完整结果的后续阶段。不得手工修改生成物或 SQL。当前具体权限由执行窗口持有。

本次有限因果阶段的实际边界：原生观测构建通过，但唯一真实 browser setup 未取得有效输入，A/B/C均未运行；主控停止后精确恢复全部临时源码和生成物，保存原图及回执。native 机制仍未决，不补跑同类探针。明确 transport/identity/effect/取消与应用输入合同具有独立的源码反例依据，可继续实施；它们不能被称为该原生错误的因果修复。恢复后的原旅程在永久源合并稳定后中央接收，不能用带标记构建或准备失败代替。

## 3. 执行模型：一次任务的请求、读取和完成由谁拥有

### 服务端生命周期

```mermaid
sequenceDiagram
  participant Entry as 原生请求/事件入口
  participant Graph as 共享不可变执行图
  participant Invoke as 本次调用
  participant Domain as service/存储
  Entry->>Graph: 取得所选图，可等待首次加载
  Graph-->>Entry: handler/provider factory
  Entry->>Invoke: 使用当前 Request/env/ctx 进入调用
  Invoke->>Invoke: HTTP policy、实时身份与对象授权
  Invoke->>Domain: 构造窄能力与本次资源 session
  Domain-->>Invoke: 业务结果/拒绝/已提交事实
  Invoke-->>Entry: 本次响应、cookie 与受控后效
```

图描述目标责任，不要求先改变现有 middleware 顺序来掩盖故障。加载图可在 isolate 复用；Request/body、请求 headers/cookie 能力、D1 session、operation context 和请求资源回调不能保存在共享图中。必须审查实际工厂闭包及原生异步恢复边，不能仅根据变量名、ALS 值或同一个 JS Request 引用证明 native ownership 正确。

同一用例只读同一事实一次，需要共同提交的写入仍在原拥有者的一次 D1 batch 内；多 service 调用不获得通用事务。Mutation 默认不自动重试，取消不撤销已经提交的事实；未知提交状态按既有原始命令和持久回执恢复。post-commit effect 的失败不翻转业务提交结果。

**当前 native 500 的具体修复必须建立在因果证据上。** 先保留真实失败图和原生 reader，对实际 ESM 首次串行、首次重叠、同代已取得图的并发作有限判别。要证明对照真的覆盖了预期获取状态；纯 JS latch 缩减通过不能排除实际模块图，Node HTTP fixture 不能代表 Worker。每次观察必须有竞争解释和可推翻条件；没有新判别信息，不重复同一运行。定位到失配机制后，修复该边并重新审查本合同，不能预先指定关 tracing、移除 clone、buffer body、提前暖机或吞错。

### 浏览器读取与身份变化

采用共同语义，复用当前 store、React Router、query 和生成客户端；不把产品端和 Admin 强制改为同一 router/cache 实现。

| 转换 | 必须发生的行为 |
| --- | --- |
| 建立一次读取 | 明确用户/会话修订、workspace、对象/query 与读取失效修订；发起者拥有 signal |
| query 改变、页面卸载 | signal 贯通 generated client/fetch，过时结果不能写入现 UI/cache |
| 换身份、换 workspace、降权 | 清除相应私有投影并终止旧读取；新读取必须重新获得服务端授权 |
| 已确认退出 | 立即清身份并卸载私有 UI；已有退出导航独占目的地；不启动新 bootstrap |
| 普通过期/拒绝 | 沿现有匿名准入规则处理；不借退出状态永久跳过权限检查 |
| mutation 响应丢失 | 不以 abort/未见 UI 成功推断未提交；保留原命令、回执和恢复语义 |

让现有 `useHttpRead` 和 Action 便利适配传递调用 options/signal，不能停留在 `current=false`；同一用户的新会话不能靠相同 userId 复用旧读取。Admin 现有 dispose、query clear、组合 signal 是可复用依据。读取契约改变须沿真实生成调用者闭环，不能只修改 hook 签名或手写生成物。

### 数据粒度与启动成本

操作契约是业务能力边界，不要求每个旧 service 方法对应一个浏览器请求。默认保留有独立分页/刷新/复用价值的操作；对于一次屏幕任务确实共享授权、读取基准或原子呈现需求的多个事实，可在 canonical browser operation 中提供任务级组合读取，内部复用相同 service。是否组合以及返回粒度由任务、一致性和测量决定，不增加逐页转发 endpoint 或巨型全局 bootstrap。

入口只加载当前壳、准入和当前路由需要的图；编辑器/图表/无关领域与消息按路由获取。优先检查真实 import 与契约投影边是否必要，再选择现有公开子入口或延迟获取。不能凭文件大小臆断冷启动原因，也不能用 optimizer include、alias 绕行或预热代替依赖职责修正。默认 locale、第一冷流程及 HMR 要分别观察，消除顺序混杂。

## 4. 第二应用：用现有 library 延伸一条真实业务链

保留 Example 现有公开内容用例，在其现有 library 场景中增加**工作区资料条目**，作为最小代表性业务。条目由应用自己的表/契约/service/repo 拥有，关联已有内容的公开标识和工作区；用户能创建、读取、编辑、删除。具体字段、长度限制、归属和同一内容是否允许重复，由同一业务负责人在实施设计中明确，不能靠通用 CRUD 生成器暗定语义。

闭环为：真实登录 → 当前工作区与实时归属授权 → 进程内调用共享 Team/Content 等窄 service → 应用表写入 → 统一 HTTP 操作 → Product 读写及 staff Admin 管理 → 撤权后拒绝与私有投影清理 → 自有历史/生成/构建产物。至少覆盖两个 workspace 和普通用户/staff 的边界。需要通知后效时，必须检查已有能力的真实语义，不能误用限定 feedback namespace 的 publisher；通知不是为了凑复用数量强塞的动作。

Example 的公共预览继续作为公开任务保留；`/admin` 的目标是使用真正 AdminApp 的 staff 工作区，公开预览应有明确的公开路由身份。具体兼容路由在业务设计中给出，不能把当前预览直接加一个静态 role 假装完成 Admin 复用。产品与 Admin 各自独立 Vite，生产仍由宿主编译同份入口。

### 已接收为设计基线的业务选择

以下业务选择已在 Example 的[领域服务](../../../apps/example/server/library/service.ts)、[仓储](../../../apps/example/server/repo/library.ts)和[应用表](../../../apps/example/db/library-schema.ts)实现，实际运行范围见中央接收；本节保留其设计依据。条目引用 docs 的原生内容身份，同工作区同内容引用唯一；note 最多 2000 字符，分页最多 50 条，更新/删除以 expectedRevision 做 CAS。所有 repo 操作按 workspaceId 约束。新条目只能引用公开已发布的 served 内容；内容下线保留笔记，source failure 不解释为空集合。删除只影响应用自己的行，不删除共享内容或工作区。

活跃且能看到工作区的成员共同维护资料，包括原生 guest；这是本应用明确的协作权限，不能由角色名称猜测。每次用户操作经 `TeamService.getTeamForCaller` 获得实时成员/owner/audience 判断，不可见仍返回原404。staff 跨工作区管理通过独立 live-admin 权限，不能传一个 bypass 标志。actor 由已准入能力提供，不能由客户端声明。取消或失回包不证明未提交，UI 不自动重放 mutation，重新读取实际状态也不宣称恰好一次命令执行。

代表性身份闭环使用预置真实账号的原生密码登录、session、封禁及工作区生命周期；Example 不因这一最小闭环安装自助注册、邮件恢复、OAuth 或 Billing。未选能力需实际关闭原生入口和依赖，不能提供假成功回调。账号运营/provisioning 仍未实现，测试 seed 不代表生产账号交付。独立 cookie 名称/前缀、secret、数据库和可信 origins 都属于所选应用，localhost 不同端口也不得串身份；Starter 原能力与同批持久化/邮件/analytics/promotion 保证保留。

现有匿名 `listExampleArticles` 合同保持；资料操作由 canonical private browser contracts 生成，不混入 public SDK/CLI。公开预览移到 `/library/preview`，旧 `/admin/publications` 提供精确本地化兼容跳转；真正 `/admin` staff 准入，`/dashboard/reading-list` 要求登录和安全返回地址。Admin 壳必须根据选择安装功能 labels/messages/account links/CMS反馈，不为接通 Example 加载整套 Starter catalog。身份、取消和完成效果使用双方共同合同，不能另建读取状态体系。

实施时新表不得引入数据库默认值，使用独立 uniqueIndex；不修改共享表或手写SQL。Example 固定继承现有两段历史的 SQL/snapshot 身份，再生成一个自身业务增量；本地 fresh/既有历史接续由主控在后续明确数据库执行范围内验收。远端操作、发布和生产 provisioning 均未因此获得授权。

Billing/CMS/OAuth/真实支付可以保持未安装。该闭环证明完整装配可被第二产品使用，不要求复制 Starter 全功能；Billing 应用注册另通过其全部真实消费者的一致性控制证明。

### 持久条目与当前内容的设计改进提案

2026-11-12 两份独立审视指出改进前的读取模型混合了三个事实：已经保存的条目、当前允许新增的引用、此刻能取得的公开元信息。旧service的完整目录失败或选择上限会阻断已有笔记读取；当时locale枚举也用于持久引用输出，停用旧语言可能使旧条目不能通过输出验证。这些是源码可推出的设计问题，尚无新生产故障证据。

推荐演进方向是：Library 持有条目、note、revision 与历史引用；新增选择按当前公开内容和 locale 验证；关联信息明确区分可用、确认不可用与暂时无法解析，不能把源失败伪装为空目录。成员、staff 和未知提交后的核对应消费同一领域结果；保留实时权限、workspace 约束和 CAS。优先改合同与读取映射，无当前需求支持增加文章快照或新历史表。

用户2026-11-12继续推进授权后，已选择[Library读取改进Delivery](library-read-resilience.md)实施这一完整切片；它不追认上一批迁移未完成。当前设计基线是：持久引用保留有界历史身份，新增/choices仍按ENABLED_LOCALES；内容结果区分available、unavailable和unresolved。现有Content只提供集合与pathname读取，未提供按存储reference入口，因此沿用窄listCollection，对持久页所需的有效locale各读一次，不用Library的200条选择上限限制已有条目。内容读取失败只使相关元信息未决，停用locale则当前不可用；授权、仓储失败不被元信息降级吞掉。精确字段与输入/输出以原生声明为准。

领域与成员/staff界面已完成中央组合接收。持久locale使用既有idField的有界opaque身份并保留原拼写；新增仍用当前enum。显式Content ActionError、授权和仓储失败继续传播，只有元信息typed failure或意外读取拒绝转为unresolved。Content自身预算不变，真实超量目录时笔记可读而元信息未决；ready集合超过Library选择上限时，仍可解析晚于该上限的已有引用。没有新增DDL、快照或缓存框架。

两端列表、编辑、创建/编辑核对共享原生三状态展示与真实note/revision。available才提供公开标题/链接；不可用和未决不泄漏旧元信息，也不锁定笔记写入。choices失败保留原草稿、命令及核对入口，隐藏旧选择并禁用新建；unknown/conflict继续锁写，采用当前记录沿既有读取失效机制刷新。中央已收13项领域unit、8项真实D1/HTTP及Example严格编译，原生生成和消息审阅/生成通过；3条生产浏览器旅程、手机390px恢复、两处全页axe及独立Product/Admin Vite完整旅程已通过。具体证据归[中央记录](../../../.controller/application-composition/xsaasr-1/central-verification.md#library-domain-source-receiving-and-native-checks)，本轮新切片已完成；原始失败和工具独立未接收状态保留。

### 数据和交付归属

Starter 的已应用 SQL/snapshot/journal 身份原样保留。Example 从一份固定、审核过的完整基座历史建立自己拥有的起点，随后在自己的真实 schema/history 生成业务增量；运行路径不再实时指向 Starter 的历史。不是按模块重排旧 SQL，也不是重建一份伪 initial。使用现有 Drizzle 流程并执行表重建 tripwire；本阶段不授权应用到远端或部署。

验收 fresh DB 重放和既有历史升级两条路径：业务条目、共享表和已应用记录均保留；共享 schema 变更分别验证两个数据库，不假设同时升级。A 的生成/检查/迁移准备/构建只读写 A 的目标，失败不能清理 B 的产物。

CI 根据显式应用矩阵验证各自 client 消费、artifact 和迁移准备，发布目标/secrets/environment/concurrency 必须一致指向该应用。可以准备发布流程而不实际发布；“本地 build 通过”与“独立持续交付已配置和验证”分开记录。

## 5. 生成、分析和验收使用同一个应用模型

规范来源仍是应用选择的 canonical contract roots、单个 operation 的投影声明和 application context。路由、provider、client、文档/SDK/CLI 从它派生，不再为“修 unused”补一份消费者注册表。

必须区分三类图：纯契约/浏览器图、服务端执行图、构建/框架发现图。Host manifest 的框架发现依赖属于第三类真实消费者；类型引用和静态 renderer 引用分别解释，不能把 package cycle 数当 native 初始化环。

对未选择的表面，明确生成器应保留的空合同与不应派生的便利包装，按已有元数据和真实消费决定；旧 operation 若由直接 RPC 或 Action 消费，不因另一包装 unused 被删除。selected-alias 控制必须断言正确应用可达、另一个应用不被错误记账，并有真正 unused 的负对照。schema、工具输入和消息 fallback 的边要进入实际图。

模块本地同名 `createContext` 的公共/私有身份与重复导出规则应作语义判定；不能批量改名、合并工厂、扩大 roots 或 suppression 来消除报告。q23 PARTIAL、未配置的边界和不支持的分析都保留为缺口。若需要修正分析模型，须用真实源码形状及真阳性/真阴性说明修正的边界；raw FAIL 在实际结果改变前不重分类为 PASS。

历史工具接收中，原生规则按共同导入者分组独立origin，当时finding含56个不同模块、各一个本地导出。“没有ESM namespace冲突”或import alias不能关闭该finding，也不能作为生成器修复依据。其证据限制继续保留在独立工具任务；按已确认的验收拆分，它不阻塞当前产品结果，也不授权恢复native analyzer/graph研究。

### 正确性、完成状态和性能分开定义

| 观察 | 开始与结束 | 保留的跨阶段保证 |
| --- | --- | --- |
| 文档导航 | 原始动作 → 目标请求/headers/commit/可用，各自可区分 | locale、目的地、身份清除与重入拒绝 |
| 工作区启动 | 原始 goto → 壳/模块/消息/bootstrap/router/首业务数据 → 可操作 | 真实 cookie/Origin/角色与深链，不靠预热通过 |
| 写入/恢复 | 原始业务命令 → 提交事实/回执 → UI 已知结果 → 交互结束 | 原命令和持久化身份、幂等、无替代写入、拒绝与重试权 |
| 性能 | 固定输入、资源环境与冷暖/并发/顺序 → 明确任务完成点 | 同时保留请求数、资源获取和体验成本；不能把功能 PASS 当性能达标 |

现有 30/5/8 秒是项目通用测试预算，未确立为产品 SLO。允许按真实阶段重构测试和制定有依据的预算；不以“旧数字不可变”驱动产品结构，也不因加时宣称修复性能。保留完整用户旅程及跨阶段不变量。所有临时观测有界、可清理，证明适用范围明确；缺失/截断事件不提供未发生证明。

## 6. 三个结果单元与主控接收

| 结果单元 | 对整体结果负责的范围 | 委派前的依赖 | 接收依据 |
| --- | --- | --- | --- |
| 执行与完成模型 | Worker/HTTP 请求生命周期、真实获取因果、客户端读取/取消、任务成本和测试观察 | 本文合同；现有失败输入与原始证据保持 | 一个贯通调用/资源模型、支持因果的修复、真实权限/并发/恢复/冷暖证明 |
| 应用装配与第二产品 | 应用扩展输入、所有默认消费者、Example 全链路、自有历史、生成/交付图 | 本文合同；与执行单元共享的窄适配签名由主控统一 | 同一个应用对象穿过 service/HTTP/UI/Admin/DB/交付，Starter 既有语义仍成立 |
| 合并接收 | 解决共享契约冲突、审查两个方案与变更、集中验证及最终目标完整性 | 前两者的实际能力和稳定源 | 原目标能力矩阵、实际相互协作、完整集成证据；主控负责 |

它们是结果边界，不是固定并发批次。分派前由主控保证整体结果、职责、共享保证、依赖和接收含义已明确；两名结果负责人形成领域方案，返回确切原生接口、消费者和反例。执行负责人拥有 invocation、实时权限、effects 与读取生命周期的专业决定；应用负责人拥有能力选装、原生认证装配、Billing/第二业务与数据交付的专业决定。跨域接口由这两名现有专业拥有者协调各自保证，主控组织共同基线、写入次序和实际组合接收，不因调度职责而取得架构决定权。只让依赖未决决定的工作等待，不要求主控先写出全部专业答案。未知 native 机制不能靠普通重构假定解决；该判别须先于会改变触发图的大幅运行改造。与其无关的可用合同和独立工作不必等待所有运行问题解决。

每份实施方案接收时回答五件事：它实现了哪条原目标；改变了什么责任/契约以及全部真实消费者；状态/资源如何获得、共享和结束；如何保留权限、数据及失败语义；什么真实结果和反例能否定它。单个测试通过、Agent 结束或文件在授权范围内都不是这五件事的替代品。

主控在方案阶段核对上述关系，在源码交付时审查实际 diff/消费者/回归与方案是否一致，并在真实组合中验收；不能转发 Agent 自评作为接受结论。内部兼容实现由负责人自主完成，不做逐行审批。若发现跨域设计假设被推翻、额外状态/注册表、绕过原生路径、减少业务断言或新资源身份，先回到本设计修正其因果，不继续拆出一个报错任务。

实施顺序及当前权属由[迁移计划](migration-plan.md)与[控制入口](../../../.controller/application-composition/xsaasr-1/AGENTS.md)记录。本文的设计决定不等于所有实现签名已稳定，也不授予迁库、部署、发布或任意检查权限。

## 7. 交付治理的依据与本轮修正

适用场景是本次跨领域迁移的分派、范围变化和接收。用户要的是可复用、可隔离并能持续演进的真实应用体系；Agent 从任务文件恢复后，也必须看见这一结果，而不只是若干报错和可编辑路径。小修仍可直接按既有领域合同执行，不强制制造完整规划链或增加常设审查者。

本次重复偏航的具体链条是：审计无法判定，被转成必须补齐分析能力；更强的实现假设变成新测试；随后每个反例又成为下一项工作。已有“围绕完整结果”的规则没有在任务扩张和交接恢复时生效。为切断这条链，项目[主线与范围规则](../../../.agent-guides/local/AGENTS.md#mainline-and-scope-control)要求将下一行动对应到未满足的交付条件，识别工具限制与额外假设，并在支线扩张时回到父结果作取舍。该规则服务当前项目协作，不修改共享 harness 或新增审批流程。

静态检验采用三个实际分界：Example 缺少实时工作区授权时，应继续完善其领域合同和消费者；分析器不能判断任意动态代码时，应保留审计限制并收回通用证明研究；恢复旧任务时，读取替换后的当前方向而不续跑旧实验。现有测试验证前两类事实，不能反向创造更强产品承诺。文档检查只证明入口和结构有效，未来是否避免再次偏航仍需由真实工作验证，不能宣称规则保证永不复发。

2026-11-12 用户进一步指出：停止偏题并不等于保留既有设计不动。长期不收敛本身应触发对功能、领域、结构和技术路线的审视。现有排查方法已有怀疑设计的原则，本轮补足其可见触发条件、替代方案比较、行动选择与模型/消费者迁移责任；项目入口只路由到该方法，不另建审查制度。正常局部缺陷继续直接修，跨模块共同缺陷允许完整边界重设计，证据不足保持有限调查，工具不足不能变成无限工具研发。两名新委员会成员独立审视当前迁移路线，主控据有依据的结论更新设计与实施；这次组织本身不证明架构有错或改进已生效。

### 排查指引的模型化设计

用户进一步要求从领域的设计表达判断方案，而不是从长段文字自行推导方法。[排查指引](../systematic-troubleshooting.md)据此重构，入口仍由项目 local guidance 和开发文档地图负责；不新增建模工具、审批角色或平行记录。

| 设计考虑 | 本次方法与边界 |
| --- | --- |
| 场景与不足 | 反复不收敛或关系矛盾时，原指引虽要求怀疑设计，却未明确怎样找到、补建和推演设计视图。局部原因明确的缺陷仍直接处理。 |
| 依据与表达 | 复用现有领域/数据状态建模方法及原生契约；以流程图表达排查决策，以选择表区分 UI、对象、状态、流程、存储、API 与定量规则的合适模型。 |
| 用户所得 | 判断设计是否支撑真实任务与必要保证，选择修复或重设计；图的数量与完整程度不是交付结果。 |
| Agent 路径 | 从既有入口找到拥有者模型；缺失则按真实声明和消费者重建，标明实际/目标/假设，再通过路径推演和证据作决定。模型足够时复用，不要求全套图或安装检查器。 |
| 静态案例推演 | 明确局部缺陷不扩成建模项目；失回包案例区分持久事实与观察状态；旧图与代码矛盾时两者均可质疑；证据不足进入有限观察，不凭图下结论。 |
| 验证边界 | 文档、链接和图语法检查只覆盖表达与结构；上述案例是方法推演，未来能否改善真实排障仍需实际使用证据。 |

### 既有规划与接收关系的修正

现有 harness 的[规划方法](../../../.agent-guides/scenarios/feature-planning.md)、[主控职责](../../../.agent-guides/roles/controller.md)和[任务记录](../../../.agent-guides/scenarios/task-records.md)已经要求上游聚合、领域模型维护和独立 Delivery 接收。本轮读取实际记录确认：Roadmap → Proposal → Delivery 本来存在；但原阶段没有聚合实际执行任务，新增任务又只归入设计阶段；执行曾把第二应用缩为匿名内容，未落实原定业务实体/租户/历史；接收过度围绕文件、报错和局部检查。这是关系维护、范围管理和语义接收失效，不能归咎于缺少一套新文档，也不能由此推导 native 500 的运行机制。

修正由现有拥有者承担：Delivery 正式聚合两个完整结果任务及主控接收任务，保留原结果覆盖、剩余缺口和模型合并责任；每项 Task 明确贡献、原领域保证和接收者；项目 local 入口补到现有 harness 方法的条件路由。主控在设计、实际 diff/消费者及真实组合上作判断，把结论写回相应结果，而非转述 Agent 的完成声明。共享 harness 是安装的消费副本，本轮不直接修改它，也不新增平行的关系/状态注册表。

有效性依赖三个具体决策：若 Example 方案只做匿名内容，因缺失本 Delivery 的原定业务结果而退回；若 Billing 只接一个新 provider，因其他真实消费者仍使用旧固定注册而退回；若有限夹具修复通过，可接收该有限结果，但原生运行、第二业务或最终审计仍未完成。收到未知 500 时，保留机制未知与有限判别，不用治理结论冒充技术修复。这些例子同时检验用户所得与 Agent 可见的行动/停止边界。

本轮被动核对关系、原计划和模型更新目的地，并以这些反例审阅分派/接收路径。它支持治理路径已明确，不证明 Agent 今后必然遵循。真正的有效性证据是下一次主控接收能否发现偏离、退回不合格方案并保留未完成目标；该证据由当前主控接收任务记录。普通兼容实现不追加用户审批，跨域决定由主控在已有授权内协调。

### 防止主控假设变成不可质疑的限制

本次用户再次指出的场景是：领域负责人知道当前实现畸形，却将主控分派中的一句建议或临时时段限制当作硬约束，持续寻找局部绕路。现有排查指南已要求指出错误任务，但实际窗口的禁止句没有明确来源和解除边界；“主控先形成整体方案”又容易被误读为“主控的专业方案不可修改”。这是决策权与反证反馈没有闭合，不能归因于执行者不服从，也不能只再加一句保持怀疑。

项目复用[约束纠偏](../systematic-troubleshooting.md#约束从哪里来谁能修正)：用户目标/权限、可证明的机制、实现假设和时段协调分别按其依据判断；领域负责人自主改变兼容实现，对共享影响给出具体反例和替代方案，主控必须回应依据并更新当前决定。整体方案拥有跨域目标、责任和协作接口，不垄断领域内部设计。local入口使此方法在选方案或首次遇到无依据限制时可发现，不必等到长时间失败。共享安装的 harness 仍不直接修改，也不新增约束数据库或审批角色。

本轮实际修正两个边界：真实图准备失败只能支持该次 invalid-setup，不能永久禁止另一个有新机制依据的调查；集中执行仍用于控制当前资源与可复核输入。身份装配和 Admin 同文件接入只依赖相关文件结束冲突写入，不依赖执行结果整个 Task source-ready。领域负责人指出强制 promotion/email/providers 无法真实装配 password-only，主控源码核实后接收这项反例，将原生认证/存储可选能力与入口关闭纳入原应用结果；不要求 no-op 或假身份。Starter 同批提交及原能力仍须保留。

静态反例检验：普通内部参数方案错误时，负责人直接修正；用户禁止发布时，专业判断不能代替发布权限；共享文件正被编辑时，协调该文件而非暂停整个结果；旧30/5/8秒没有SLO依据时，按任务测量重新定义而不要求加时算修复；新因果证据出现时，可提出不同调查，不能用旧“一次”拒绝。以上建立可操作的纠偏路径；本轮接收身份装配反例是一次实际使用，完整源码及业务效果仍待中央接收，不能宣称机制普遍有效。

独立通用审查进一步反证了本方案的强表述：“主控拥有整体技术方案/共同契约”不只是措辞可能被误读，也可能实际夺走专业决定权。现已按上文两名现有拥有者的责任收窄为协调与组合接收，不新增架构 Agent。目标 harness 当前源码已覆盖多数专业协作/整体贡献合同，本项目消费副本较旧；不能把本项目失效直接归给目标最新版。通用规则仅建议补争议约束方法，尚未修改、构建或安装；[独立报告](../../../.controller/application-composition/xsaasr-1/tasks/harness-principles-review.md)保留归属、建议文本和限制。
