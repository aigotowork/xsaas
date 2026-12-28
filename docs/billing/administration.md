---
schema: document
status: active
description: 按商业运营场景组织 Billing 后台的说明、对象导航、查询与处置流程
links: [entitlements.md, ../../.controller/billing-platform/console-proposal.md]
---

# Billing 商业管理后台

> [文档地图](../README.md) · [领域入口](README.md)

Better Auth 的 Stripe 连接及其真实价值、workspace Customer 归属、官方插件能力边界和运维步骤见 [身份与 Stripe 集成](auth-stripe-integration.md)。该连接只接入原生签名 Webhook，不新增用户 Customer 或插件订阅账本。

本方案解决管理员的四类问题：卖的是什么；谁买了、钱与权益到了哪里；当前拥有什么、为什么；出了问题应如何查证与处理。以管理员任务组织导航，以对象关系连接详情，以权威服务提供状态与操作。本方案已采用，领域源码已实现。下文保留场景与边界；此前检查与未通过的浏览器证据沿[Billing 集成记录](../../.controller/billing-platform/tasks/console-integration.md)，当前完整本地验收由[统一后台集成](../../.controller/admin-console/tasks/integration.md)承接，尚未完成。

## 改版前基线与缺口

以下是2026-11-01设计调查时的源码基线，解释本轮改版动因；不是当前实现清单。已有实现及先前冻结候选的验证见 [原管理设计](../../.controller/billing-platform/tasks/admin-design.md)。

| 当前实现 | 能力 | 本轮发现的不足 |
| --- | --- | --- |
| `/admin/billing` → `catalog` | 进入目录与草稿编辑 | 默认入口偏配置，缺少日常查单/查异常的任务入口 |
| [目录页面](../../packages/saas-admin/src/features/billing/catalog/screen.tsx)及编辑器 | 选择定义、关联 ID 跳转、原始 JSON、新建/复制/校验/导出、销售就绪表 | 类型混在一个选择器；业务说明、结构化详情、反向引用、搜索与版本深链不足 |
| [目录合同](../../packages/saas-server/src/modules/billing/catalog/contracts.ts)和 [schema](../../packages/saas-server/src/modules/billing/catalog/schemas.ts) | ID/revision/name、类型与规则 | 没有通用 description 字段；strict schema 不接受随意添加字段 |
| [工作区服务](../../packages/saas-server/src/modules/administration/billing/workspaces.ts)及页面 | 名称/slug/成员邮箱查找；工作区内授予、余额、批次、消费、发放、账本、事件筛选 | 尚无平台购买集合、购买详情、付款事实详情及跨工作区异常入口；客户权益缺少一眼可读的来源解释 |
| [Commerce](../../packages/saas-server/src/modules/billing/commerce/service.ts)、[履约](../../packages/saas-server/src/modules/billing/fulfillment/service.ts)、[账本](../../packages/saas-server/src/modules/billing/ledger/contracts.ts) | 已持久化购买、付款事实、发放与尝试、授予、消费、流水及事件 | 数据存在不等于管理员能定位；现有读取主要受固定 target 限定，需补管理查询与关联投影 |
| 既有团队计费与订阅镜像 | 当前 app 订阅动作仍直接调用 Stripe，team 保存 customer/subscription/status/interval 等镜像 | 与新原生 billing_purchase 并存；购买列表为空不能推出客户没有有效订阅，旧镜像也没有可猜测的固定目录版本 |

因此属于商业管理产品层不完整，也有查询服务缺口；无需重做支付、发放或账本引擎。行业常见的“目录 / 交易 / 客户资产 / 异常处置”是组织参考，本轮没有实际操作外部管理台，不把经验当作外部产品观察证据。

## 场景与优先顺序

| 场景 | 管理员的问题 | 进入与结束 |
| --- | --- | --- |
| 理解或准备商品 | 这个版本收多少钱、卖给谁、发哪些权益、如何计费、能否购买？ | 商品搜索 → 固定版本详情 → 权益包/规则 → 绑定就绪；需要修改则复制新版本 → 校验/导出 |
| 用户反馈已付款未到账 | 这是哪次购买、哪期付款？哪些效果到账、待发、受阻？ | 邮箱/购买号/Stripe 对象查找 → 购买详情 → 付款事实 → 原发放 → 可支持的恢复 → 原记录结果 |
| 核对客户权益 | 为什么能用某功能、额度是多少、何时到期、可用余额怎么算？ | 客户查找 → 工作区/资源资产 → 有效权益及来源 → 授予/批次 → 购买或人工操作 |
| 人工赠送或纠错 | 给谁、给什么版本、影响多少、是否重复？ | 客户上下文 → 选择包/日期/原因 → 预览 → 幂等执行 → 逐项发放结果/审计；撤销和调整分别处理 |
| 调查扣费或长时间预占 | 什么操作、按哪版规则、预占多少、实际扣多少、结果能否证明？ | 消费查询 → 操作详情 → 费率/分配/阶段事件 → 业务执行依据；仅通过可信服务结算或释放 |
| 日常处理异常 | 今天哪些真实事项需要人处理？ | 异常工作台 → 按原因/状态筛选 → 对应对象详情 → 支持的动作 → 更新后状态/返回队列 |

优先完成“查购买 → 查付款 → 查发放 → 安全恢复”和“看懂商品 → 理解权益/费率”。日常需要的信息直接出现在页面，技术原文作为进一步查证的依据。

通用商业后台还会遇到订阅试用/续费/取消、退款/争议、发票和付款失败。这些在购买详情中提供实际状态与支付服务入口；使用 Stripe 已有能力时，明确哪些操作由 Stripe 执行、哪些本地仅持有镜像。折扣营销、税务、财务收入确认等属于按产品选择的扩展，不在没有合同和数据时补一组看似完整的菜单。

## 对象与关系

静态配置关系与运行事实分开展示，不能把配置图当作某个客户已经获得的权益。

```mermaid
flowchart LR
  Product[商品固定版本] -->|包含| Package[权益包固定版本]
  Package -->|授予| Entitlement[功能 / 容量 / 周期额度]
  Package -->|发放积分| Wallet[钱包定义]
  Product -->|约定费率| Meter[计量与计价规则]
  Meter -->|扣减，可同时扣多种额度| Wallet
  Meter -->|扣减| Entitlement
  Binding[Stripe 账户 / 模式 / Product / Price] -->|映射| Product
```

```mermaid
flowchart LR
  Purchase[购买记录] -->|多期付款及退款/争议事实| Payment[付款事实与覆盖期]
  Purchase -->|依固定规则规划| Fulfillment[逐效果发放与尝试]
  Payment -->|提供资格与覆盖期| Fulfillment
  Admin[人工发放，有操作者和原因] -->|独立来源| Fulfillment
  Fulfillment -->|实际产生| Grant[授予 / 积分批次]
  Grant -->|汇总为当前可用状态| Asset[客户权益与余额]
  Operation[业务消费操作] -->|分配预占和结算| Grant
  Operation -->|追加| Ledger[账本与过程事件]
```

第二张图表示领域关联，不承诺数据库有 Payment→Fulfillment 的直接外键。实际需按购买、来源、效果、覆盖期及原始快照解析，存在歧义时显示范围与缺口。每个购买可对应多个付款期、每期多个发放效果、每个效果多次尝试；集合计数按各自对象粒度计算。

“资源”有两种含义：目录定义的资源类型（如某个应用的 project），以及属于某个工作区的实际资源实例。模板没有默认业务资源库；实例名称、归属与详情链接必须由业务 adapter 提供。不得仅靠一个任意 resourceId 展示或发放权益。未接入时明确显示未接入。

## 页面体系

Billing 局部导航保持稳定，避免给全站侧栏增加每一张表。建议六个入口：工作台、商品与权益、购买与订阅、客户资产、消费记录、审计记录。支付绑定属于“商品与权益”子页；发放队列属于工作台，并可从购买/客户上下文进入。

| 页面与建议路径 | 首要职责及默认内容 | 关联、动作与返回 |
| --- | --- | --- |
| 工作台 `/admin/billing` | 待处理事项，显示异常原因、范围、对象、年龄、下一步；附主要任务入口 | 原因筛选 → 对应购买/发放/消费详情；返回保留队列条件 |
| 商品与权益 `/admin/billing/catalog` | 按商品、权益包、权益定义、钱包、计费规则分类；类型内搜索、销售/版本筛选 | 名称/摘要/类型/版本/就绪状态 → 对象详情；原始 JSON 与编辑器作为次级入口 |
| 目录详情 `/admin/billing/catalog/[collection]/[id]/[revision]` | 当前固定版本的业务说明、结构化规则、直接与反向关系、销售范围 | 关联包/权益/钱包/meter、历史版本、使用该版本的购买；复制新版本与查看 JSON |
| 支付绑定 `/admin/billing/catalog/bindings` | 环境、Stripe 账户、test/live、内部版本、Product/Price、金额周期比对、阻塞说明 | 到固定商品版本、授权 Stripe 控制台对象；配置准备/校验与发布流程说明 |
| 购买与订阅 `/admin/billing/purchases` | 一次购买一行；客户、商品版本、购买时间、购买状态、发放摘要、人工核对提示 | 类型/状态/产品/客户/时间/外部 ID 查询 → 购买详情；订阅是有独立筛选的关联视图 |
| 购买详情 `/admin/billing/purchases/[purchaseId]` | 谁买给谁、固定条款和绑定快照；付款事实/覆盖期；应发/已发/待发/失败明细；人工核对原因 | 到发放、授予、客户、外部支付对象；操作必须归属于具体记录 |
| 发放队列 `/admin/billing/fulfillments` | 一次逻辑效果一行；来源、受益者、包/效果、到期/计划时间、执行状态和错误 | 进入现有发放详情并增强业务摘要/上下游；原身份重试后查看同一记录 |
| 客户资产 `/admin/billing/workspaces` 及 `[workspaceId]` | 查客户，选个人/共享工作区与资源范围；有效功能、容量/额度、当前余额、近期购买及异常 | 从当前权益查来源，从余额查批次；上下文人工发放/调整/撤销。动作表单按需打开 |
| 消费记录 `/admin/billing/operations` | 一次业务操作一行；工作区/资源、业务动作、meter 版本、预占/实扣、状态、时间 | 到现有操作详情：阶段时间线、计价解释、批次分配、相关账本/事件与执行依据 |
| 审计记录 `/admin/billing/audit` | 谁在何时为何对什么做了什么、结果怎样；事件粒度有明确说明 | 操作者/动作/来源/对象/时间过滤 → 对应原操作；不替代购买、消费业务列表 |

订阅不是“每次续费新建一张购买”。现有购买上有 subscriptionId/itemId，续费另有付款事实；暂无独立完整订阅生命周期读模型。首片可按订阅类商品与 subscriptionId 聚合查看原购买/每期事实，明确标记缺失数据。独立订阅中心、换套餐、按比例退款等需原生合同后建设，不先放不可用按钮。

当前还有既有 app 订阅路径和 team 上的 Stripe 镜像。订阅视图必须按真实来源读取并标记“原生购买记录 / 既有订阅镜像”，以验证过的账户与 subscription ID 关联，防止重复呈现。镜像状态、原始购买与付款事实的完整度分别显示；缺少历史目录版本或本地付款事实时不猜测、不制造迁移订单。当前客户权益仍由实际有效权益服务判定。统一呈现是本次目标，改造既有支付路径或迁移老订单不是本次前提。

既有 team 镜像没有 account/mode 字段；当前部署的支付账户/模式未确认时，不仅凭相同 subscription ID 跨来源合并。标注来源及关联未确认，比生成一条错误的统一订阅更准确。

客户权益摘要中还可能包含既有套餐/免费基线生成的虚拟授予，当前 `entitlements/service.ts` 已组合这类来源。它们不等于 D1 上可独立撤销的人工授予；来源链接进入实际套餐/镜像上下文，按服务支持决定可用动作，不能给虚拟 grant 展示“撤销此条”。

## 详情、说明和可视化

### 各类对象都要能读懂

| 对象 | 业务说明 | 必须结构化解释的规则 |
| --- | --- | --- |
| 商品 | 适用人群、用途、固定版本 | 价格/币种/付款周期、数量含义/上限、试用、包含包和费率、是否销售及能否结账 |
| 权益包 | 提供什么、用于订阅还是补充发放 | 按效果逐行：功能、基础/叠加容量、周期额度、积分数量、发放周期、有效期、资格条件 |
| 权益定义 | 允许什么或限制什么、适用范围 | 功能开关/容量/周期额度、单位、合并算法、时间锚点；定义不等于当前客户已有额度 |
| 钱包 | 余额用途、计量单位与现金区别 | 积分批次、到期顺序、可用/预占/消费；历史快照与当前余额明确区分 |
| 计量规则 | 哪项业务操作消耗什么 | 计量单位、前提功能、固定/按单位/分块公式、实际扣哪些额度；混合 debits 会同时扣减，不能画成自动“免费额度用完再扣积分” |
| 支付绑定 | 绑定的用途及环境边界 | 内部固定版本与 Stripe 对象、账号/test-live、期望条款与验证结果、停售/缺绑定/冲突原因 |
| 资源类型/实例 | 该资源是什么、归谁管理 | 类型 scope、归属、业务详情入口和 adapter 可用性；现有 adapter 仅验证归属，名称与详情链接属于待补展示合同，默认 registry 无业务资源 |

默认按“业务摘要 → 规则明细 → 相关对象 → 记录/技术依据”渐进展示。JSON 默认折叠；错误原因与影响不能折叠。金额使用币种及小额单位规范格式化，周期与时区可见；`base=max + add=sum` 等规则提供本地化人话与公式。

例如当前静态 `pro-monthly@1` 详情可以直接呈现下表，而不是要求管理员阅读 JSON。这是从原定义派生的设计示例，不代表线上已有相应页面或已绑定 Stripe。

| Pro · 按月 · revision 1 | 内容 |
| --- | --- |
| 购买条款 | USD 20 / 月；数量上限 1；试用 7 天 |
| 包含权益包 | `pro-entitlements@1`，可进入详情 |
| 席位容量 | 基础容量 3 个；在订阅访问有效期内有效 |
| 项目容量 | 基础容量 20 个；在订阅访问有效期内有效 |
| 积分与消费费率 | 此版本未包含积分发放，未约定 meter；不添加未来产品承诺 |
| 支付准备 | 来自当前环境的 readiness；缺少绑定时解释原因和准备步骤 |

新建商品的业务说明则回答“为什么提供这些能力、适合什么场景”；上表中的金额与权益数量始终由原生规则生成。

### 描述模型与不可变边界

1. **规则本体**仍由 `apps/starter/catalog/<collection>/<id>/<revision>.json` 唯一决定。金额、数量、周期、资格、有效期、范围、计价/组合方式、固定依赖等变化新增 revision。不要给旧文件补字段绕过历史保护。
2. **可维护说明**已增加构建期内容目录 `apps/starter/catalog-content/<locale>/<collection>/<id>/<revision>.json`，以精确 collection + id + revision + locale 关联业务说明。[原生 schema](../../packages/saas-server/src/modules/billing/schemas/catalog-content.schema.ts) 仅允许身份字段及有界 `summary`、`description`、`usageNotes`；[registry](../../packages/saas-server/src/modules/billing/catalog-content/registry.ts) 拒绝未知定义、路径身份不符和规则/支付扩展字段。现有定义已提供 en/es/zh 说明；没有精确语言/版本的说明时返回 null，页面明确提示并展示原结构化规则。
3. **规则字段解释**（什么是覆盖期、预占、基础额度等）属于 en/es/zh UI catalog，目录界面独占 `Client.Admin.Billing.CatalogConsole`。说明只匹配当前 locale 和精确 revision，不回退到另一语言或版本；缺说明不隐藏规则，也不把规则名称冒充翻译。说明 JSON 同样经校验、代码审核和构建生效，不在 D1 创建第二套目录来源。
4. **商业承诺**如“每月发 500 积分”必须来自对应规则/快照的结构化呈现。新增义务需要新版本；可维护说明不能改写历史条款。需要纠正历史说明时标注为当前解释/注释，购买详情的原条款仍按原版本与快照展示。合同性文案若需冻结，另纳入相应新 revision 的发布条款。
5. 绑定说明复用固定商品说明和字段解释；绑定对象另显示当前环境及历史快照，不向不可变 PaymentBinding 随意添加编辑性注释。资源说明由业务注册内容提供，并与目录内容共用展示接口。

后台的新建/复制流程同时准备规则与说明，表单中有示例、边界和实时业务预览。现有 JSON 编辑/校验/导出仍可用，但不是唯一理解方式。说明目录只解决表达，不充当新的规则引擎。

### 目录实现与验证边界

目录现已通过 [live-admin wrappers](../../packages/saas-server/src/modules/administration/billing/console/catalog.ts) 接入真实发布目录、精确说明和现有 readiness 服务。`/admin/billing/catalog` 提供类型集合、全目录名称/ID/当前语言说明搜索、精确版本与销售筛选及 URL 分页；固定版本详情展示结构化商品/效果/计价规则、一跳正反关系图与等价表、保留版本、按需展开 JSON。`catalog/bindings` 区分当前环境 readiness 与保留账户/模式映射；`catalog/editor` 沿用原安全动作完成新建/克隆、校验、下载与会话草稿恢复，不发布规则或写支付方。

[原生内容/关系合同](../../packages/saas-server/src/modules/billing/catalog-content/contracts.ts) 与 [页面合同](../../packages/saas-server/src/modules/administration/billing/console/catalog-contracts.ts) 持有精确声明；字段值直接来自固定规则，不建立第二套权益或计价算法。目录/详情/绑定之间保留规范化查询与选择，返回地址限于已知目录路径。动态购买引用和客户资产不是静态关系图的一部分，仍由对应业务查询提供。

目录 owner 的定向内容/搜索/导航/schema 检查及 E2E 定义见 [实现 Task](../../.controller/billing-platform/tasks/console-catalog.md)。本节表示源码已连接；当前真实 Vinext 候选的构建、样式/水合、窄屏交互与完整浏览器验收由[统一后台集成](../../.controller/admin-console/tasks/integration.md)执行，此前 nene 的首轮浏览器检查未通过。说明作者通过源文件准备/审核/发布；当前编辑器只导出规则草稿，不宣称已有在线业务说明发布表单。

### 关系图与状态

对象详情以当前对象为中心展示一跳上下游，边标记“包含 / 授予 / 扣减 / 被引用”；有多个来源时保留多个链接。点击可进入固定版本详情；旁边提供等价关系表和反向查找。复杂全目录图按对象展开，避免一张无法阅读的缩略全景。

购买详情按覆盖期展示付款与发放明细；消费详情沿已有 sequence 展示阶段事件，同时保留外部发生时间与本地记录时间。支付 Webhook 可能延迟/乱序，不能仅按时间连线暗示严格执行顺序。缺失关联显示缺失，不能填造完整链路。

消费列表将获准用量上限 `upperBound`、实测业务用量 `actualUsage`、各额度的预占 `charges` 和结算 `settledCharges` 分开呈现并标单位；实测用量为空表示待确认，不是零。当前通用表的 `actualUsage ?? upperBound` 不能直接作为新页面“消费金额”。

### 关键页面的信息布局

| 页面区域 | 商品详情 | 购买详情 | 客户资产详情 |
| --- | --- | --- | --- |
| 标题与定位 | 名称、业务摘要、固定 revision、销售状态 | 购买号、受益客户/工作区、来源与固定商品版本 | 客户/工作区名称、个人/共享、当前资源范围 |
| 首屏主要判断 | 金额周期、包含哪些能力、销售阻塞原因 | 付款、发放、人工核对三项分开的状态；关键异常与原因 | 当前有效功能/容量/额度与当前余额；异常提示 |
| 主体明细 | 权益效果表、发放/有效期、计费公式、scope | 按覆盖期的付款事实及逐项发放，支持展开尝试 | 每项权益的合并来源、数量/有效期；余额分解为可用/预占/已消费与批次 |
| 上下文动作 | 复制新版本、准备/查看草稿 | 进入具体发放/支付对象；按服务能力恢复 | 人工发放、调整、撤销具体持久授予，按需打开表单 |
| 查证资料 | 固定依赖/反向引用、绑定、原 JSON、发布路径 | 原绑定与条款、关联授予、事件、Stripe IDs | 原购买/订阅/人工来源、历史记录与事件 |

高频调查先看到业务事实和异常；完整编辑器、人工动作表单和原 JSON 不同时占满首屏。宽屏使用可同时对照的主明细与摘要区域；窄屏按同一判断顺序排列，关系入口、错误和动作不能因收起侧栏而消失。表格保留必要的横向阅读区域，状态不能只靠颜色表达。

状态至少分四栏：

| 维度 | 来源与含义 | 典型歧义处理 |
| --- | --- | --- |
| 购买/付款 | 购买当前状态 + 每条不可覆盖的付款/退款/争议事实 | 显示曾付款及后续退款，不用单一“成功”掩盖历史；本地非完整 Stripe invoice 镜像 |
| 发放执行 | 每个计划效果、每次尝试、应执行时间、实际授予引用 | 未来计划是待到期执行；部分成功、受阻、待重试分别汇总；已付款不推出已到账 |
| 当前权益 | 当前时间、撤销/过期、有效来源与权威余额计算 | 发放成功可能已过期；批次记录余量不等于当前可用总额 |
| 消费执行 | reserved / started / reconciliation_required / committed / released | 结果未知保留预占；不能把超时当成可释放证明 |

计费金额、现金收款、退款、积分变动分别标单位与口径。不能用购买商品单价乘数量代替实际收款，也不能用 Webhook/发放行数计算订单数或收入。MRR、税务、完整现金对账报表留到有对应事实模型再建设。

## 搜索、筛选与查询边界

不用一个搜索框混合所有对象并返回无法解释的结果。每个集合有领域搜索和筛选；工作台可提供有类型的快捷定位（购买号、发放号、消费号、Stripe 对象），结果明确对象类型、工作区和跳转位置。

| 集合 | 建议查询维度 | 约束 |
| --- | --- | --- |
| 目录 | 名称、ID、说明文本、类型、精确 revision、在售/历史、就绪状态 | 静态全目录可内存检索；说明只对已加载的配置全集检索，明确语言 |
| 客户资产 | 邮箱/姓名、工作区名称/slug/ID、个人/共享；后续按商品/权益版本查受益对象 | 先分清购买操作者与受益工作区；用户可属于多个工作区；“曾购买”和“当前仍有该权益”采用不同查询 |
| 购买/付款 | 购买 ID、购买者、受益 workspace、商品固定版本、购买/付款时间、状态、核对原因、Stripe 对象 | 外部 ID 需限定 provider/account/mode；时间字段明确是创建还是付款发生时间 |
| 发放 | fulfillment ID、workspace/资源、purchase/admin 来源、固定包/效果、状态、计划时间/最近尝试时间 | 全平台队列与具体 target 列表明确区分；工作区总览是否含资源分支有显式选项 |
| 消费 | operation/correlation ID、workspace/资源、业务动作、meter 精确版本、状态、创建/更新时间 | 一操作一行，不按账本分配或事件重复计数；内部查证字段仅 staff 可读 |
| 审计 | 操作者、动作/事件、对象/来源、结果、时间 | 展示事件与业务操作的粒度；原始原因与内部证据不进入客户投影 |

动态数据查询应在服务端覆盖声明范围，采用有界输入、白名单排序与分页；不能下载前 25/100 条后以客户端筛选冒充全局搜索。多条件筛选保存在 URL；修改筛选清空 cursor。游标绑定规范化筛选、排序、时间语义与范围，默认稳定 `createdAt DESC, id DESC`，必要时按目标集合的规范时间调整。

事件流保留现有 `sequence` 排序，不套用其他集合的创建时间排序。现有事件/发放历史的日期过滤依据本地 `createdAt`；按发生时间、应发时间或更新时间筛选属于新增查询能力，应有显式 timeField。余额摘要不是历史快照，不能沿用历史列表的日期条件暗示“当时余额”。

目录详情的反向引用先保证静态配置全集准确（哪些包/商品/meter 引用此固定版本）；涉及客户的“哪些购买/授予使用此版本”调用独立动态查询。历史使用与当前有效分开，不能把包成员关系推断为客户此刻拥有某权益。

返回路径保存原集合条件，深链打开仍有明确上级与对象身份。搜索无结果、全范围无数据、授权拒绝、读取失败分别表达。数量只有在确实查全且口径一致时显示“总数”；否则显示“本页 / 已加载 / 还有下一页”。

当前工作区到记录详情的来回仍会丢失部分 search/page、日期、状态、cursor 或资源上下文。新链接须保留受限站内来路，提供“返回查询结果”；更换关联对象时不携带上一集合的 cursor。深链无来路时回到明确上级。草稿与原幂等请求身份遵循现有寿命，输入变化使原预览失效，不能为一次结果未知的请求自动换 key。

### 管理读取合同

管理集合明确三种范围：`platform`（平台）、`workspace + includeResources`（工作区本级或包含资源分支）、`exactTarget`（精确工作区/资源）。当前没有 resource 的 target 仅代表工作区本级，不能称作全工作区总览。现有发放服务可按 workspace 读取全部分支，但 admin wrapper 使用 exact target；原生 ledger/purchase 查询主要也为 exact target。

| 读取能力 | 原生领域应提供的事实 | 需要新增的边界 |
| --- | --- | --- |
| 购买/订阅定位与详情 | 购买及条款/绑定快照、原生或镜像来源、每期付款事实与处理状态 | staff 平台列表、固定版本/时间/状态/客户过滤、有类型 Stripe 定位；来源和关系完整度 |
| 发放集合与尝试 | 效果身份/target/source、dueAt/code/nextAttemptAt/createdAt/updatedAt、最近尝试与次数 | 当前 Fulfillment DTO 未暴露这些全部调度字段；列表 attempts 空数组表示未加载，不能当成零次；尝试详情分页 |
| 消费与资产来源 | operation、各 debit、allocation→bucket→grant→source、有效权益/余额 | 现有原生合同缺 allocation 读取；需有界关联投影，不能从当前一页批次猜测来源 |
| 审计与异常 | 原对象引用、sequence/时间语义、来源、原因和服务实际支持的动作 | 独立管理范围、原生共享 selector、可解释的观察时间与覆盖范围；查询不自动处置事项 |

先分页根对象，再按根 ID 有界读取摘要；付款/发放/尝试/分配/事件各有独立分页，不能多子表 JOIN 后统计，也不能每行再查询详情或一次加载全部续费历史。当前原生购买列表虽限制根条数，仍会加载这些购买的全部付款和发放；新增平台查询不能直接放大该做法。

外部关联使用 `(provider, accountId, mode, kind, id)` 定位，允许返回多个匹配对象。invoice/paymentIntent/charge/Price 等部分 ID 目前只在 JSON 快照里；需要可索引字段或领域拥有的对象关联读模型，并标记历史回填覆盖范围，不能全表 JSON contains 冒充完整搜索。关系不存在或无法证明时返回 unknown/ambiguous/unsupported，不当成空集合。

代表数据上的索引与查询计划应由实现片实际验证。候选索引围绕全局创建时间、商品版本、发放来源/应发时间、异常操作状态等实际入口选择；不为所有过滤组合穷举索引。详细源码证据、读取草案与索引候选见 [查询调查](../../.controller/billing-platform/tasks/console-queries.md)；该记录的建议不是现有原生 API。

## 异常与管理操作

工作台先用真实事实组织少量可处理队列，不铺无意义 KPI：

| 事项 | 权威依据与范围 | 可行下一步 |
| --- | --- | --- |
| 发放受阻/待重试 | fulfillment 状态、code、dueAt、nextAttemptAt；正常未来计划不算异常 | 查看付款资格、原效果与尝试；满足服务前提后重试原身份 |
| 付款事实尚待处理 | 已确认付款且处理标识为空，结合发生/记录/重试时间 | 显示处理中与延迟；自动恢复/人工查证走实际服务，不增加没有消费者的“重放”按钮 |
| 退款/争议待核对 | reversal.requiresReview、原购买、授予及已消费/预占事实 | 查看影响；既有撤销/调整服务不能冒充现金退款或“退款已处理” |
| 消费结果待核对 | reconciliation_required 及业务执行证据 | 交给可信执行/恢复服务，不能一键按假定用量结算或无证据释放 |
| 长时间预占或执行中 | 非终态 + 清晰的时间阈值/观察时间；只是调查提示 | 进入操作详情查证，不据此自动解冻 |
| 新销售受配置阻塞 | 当前 sales 精确版本的 readiness；不等同远程实时检查 | 查看缺绑定、模式/账户冲突或条款不符；到 setup/发布流程修正 |

“待人工核对”若只有事实标记而没有处置记录，不能伪造已解决状态。需要新增时使用关联原对象的持久处理记录（原因、决定、执行者、结果与关联动作），不把 immutable payment fact 改成“已读”来完成处理。现已由[核对原生服务](../../packages/saas-server/src/modules/billing/queries/reviews/service.ts)与`billing_review`持久记录实现：原因、决定、操作者、结果、原对象和可选关联动作只追加，requestKey重放绑定原参数。核对记录不会消除原事实异常，也不执行现金退款或随意释放预占。

`processedAt` 只说明付款事实处理过，不证明所有权益到账，也不清除退款核对事项。正常等待重试与逾期未处理分开。签名失败、对象不匹配等未入库事件目前没有统一持久收件箱，因此工作台只承诺覆盖已持久化事实，不能称为所有 Webhook 失败的监控面板。

人工发放、撤销、余额调整、重试仍复用现有服务：固定目标 → 有原因的预览/后果 → 幂等请求 → 原记录结果 → 审计。真实 Stripe 退款、订阅换购/取消入口必须遵循其现有合同与权限，不能从后台直接修改购买 status。购买资格与角色权限不互相替代。

目前只有包发放已有独立 preview 合同；撤销、调整、重试先显示已知后果及原因确认。若要承诺精确预览，需领域暴露与执行相同的 selector，不由 UI 模拟事务结果。撤销后的 held/consumed/requiresReview 必须显示，不能统一提示为全部资金已退回。

## 服务与实施切片

页面只使用 live-admin wrapper 和各领域的读/写接口。管理查询可以比客户投影更完整，但不能反向复用 staff 投影给客户。精确的 TypeScript 合同在实际实现时成为唯一声明，本方案不建立并行 DTO 规范。

当前权益 `getSummary` 会在目标范围触发已付款恢复与到期发放；新平台集合查询不能对所有客户循环调用此函数来生成总表。应由领域明确“已有事实快照查询”与“目标级恢复后的当前状态”的语义、成本和副作用；客户详情需要权威有效状态时保留真实服务行为，避免另造一套计算规则。

现阶段沿用实时平台管理员授权，不因购买某套餐授予后台权限。查询服务可以按对象职责拆分；未来确有运营、客服、财务分工时再细化 read/grant/adjust/retry 等权限，页面隐显不替代服务端授权。任何导出也必须采用同一查询范围、权限与客户/内部信息边界。

| 切片 | 完整交付路径 | 需要补齐的能力与验收 |
| --- | --- | --- |
| 1：看懂商品 | 按类型查商品 → 固定版本详情 → 权益包/规则 → 绑定原因 → 返回原搜索 | 内容 schema/registry 与规则投影、反向关系、结构化说明/公式、绑定详情；旧定义字节不变；已发布规则只读；宽窄屏/键盘可操作 |
| 2：查单与发放 | 邮箱或 Stripe ID → 购买详情 → 对应付款期/效果 → 原发放 → 恢复 → 原结果/队列 | 平台购买/付款/发放查询、详情与范围绑定 cursor、逐期逐效果汇总；成功/未来/失败/部分退款样本；一效果多次重试不重复发放 |
| 3：解释客户资产与消费 | 客户 → 工作区/资源 → 有效权益来源/余额批次 → 消费与固定费率 → 账本/事件 | 权威有效权益摘要、原来源跳转、全局消费查询与详情增强；个人共享隔离、未接入资源、过期/预占/已消费解释 |
| 4：持续运营 | 异常工作台 → 原对象处置 → 持久结果/审计 → 返回原队列 | 共享异常 selector、查询/索引、明确阈值与口径、人工核对记录（确需时）；异常分支复用真实操作，不做独立状态副本 |

切片 1 与切片 2 的查询合同调查可并行；平台级查询的索引按真实查询模式另行设计，不能为所有字段穷举复合索引。需要改 schema 时再遵循自动生成、审阅和 additive migration 规则。本轮已由唯一schema owner生成并冻结`20261031225659_billing_console_queries`：1个核对记录表和36个按实际读取入口选择的索引；完整SQL/snapshot已检查，无重建或删除。迁移与查询计划证据归[查询实现任务](../../.controller/billing-platform/tasks/console-commerce-query.md)。

各切片实现后运行相应项目检查及真实本地 D1/browser 路径；设计稿、单测、模拟 Stripe、真实 sandbox 付款分别记录证据。上线与 provider 验收仍沿原部署边界处理，不以本方案声称已完成。

三条完整验收路径及中断分支见 [运营路径调查](../../.controller/billing-platform/tasks/console-experience.md)：商品理解/新版本导出；已付款未到账/原发放重试；客户资产/消费来源核对。此前两项独立源码调查已完成；本轮真实模块实现与定向验证已交集成任务。真实provider验收与发布仍保留原边界。


## 当前源码支持与集成接受

| 完整路径 | 已实现的原生支持与页面 | 验证责任 |
| --- | --- | --- |
| 看懂商品 | 精确版本/语言的构建期说明JSON、全目录搜索、结构化规则/计价公式、一跳正反关系、bindings/readiness和规则草稿克隆/校验/导出；不改原定义 | [目录实现](../../.controller/billing-platform/tasks/console-catalog.md)已冻结；完整样式/水合和窄屏路径由集成接受 |
| 查购买与发放 | [原生查询合同](../../packages/saas-server/src/modules/billing/queries/commerce-contracts.ts)及[管理读取](../../packages/saas-server/src/modules/administration/billing/console/commerce.ts)连接购买/订阅/发放集合与详情；付款、效果、尝试各有独立游标；Stripe身份限定账户/模式，native/legacy保留真实来源 | [查询实现](../../.controller/billing-platform/tasks/console-commerce-query.md)与[交易界面](../../.controller/billing-platform/tasks/console-commerce-ui.md)持有定向D1/语义检查；浏览器原身份丢回复/重放由集成接受 |
| 解释资产与消费 | [资产查询](../../packages/saas-server/src/modules/billing/queries/assets/service.ts)、[消费查询](../../packages/saas-server/src/modules/billing/queries/operations/service.ts)、[分配来源](../../packages/saas-server/src/modules/billing/queries/allocations/service.ts)接客户搜索、精确当前权益、显式含资源列表、全局消费和结构化详情；余额沿权威selector，虚拟来源不可撤销 | [资产实现](../../.controller/billing-platform/tasks/console-assets.md)已冻结并定向D1验证；完整跨页和动作路径由集成接受 |
| 异常与核对 | [异常selector/读取](../../packages/saas-server/src/modules/billing/queries/exceptions/service.ts)、[事件审计](../../packages/saas-server/src/modules/billing/queries/audit.ts)、[只追加核对](../../packages/saas-server/src/modules/billing/queries/reviews/service.ts)接工作台、审计和原对象核对页；声明观察时点与已存事实覆盖范围 | [工作台实现](../../.controller/billing-platform/tasks/console-workbench.md)已冻结并验证D1索引/重放；权限拒绝、持久结果与返回由集成接受 |

后台采用Ant Design 5 + ProComponents，复用现有Valibot/RHF、安全动作、RSC与live-admin授权。共享provider只在admin布局出现一次，保留locale/dark/SSR；选型和约束沿[实施约定](../../.controller/billing-platform/console-rules.md)。有限旧稳定图叠加provider/nav的真实Vinext构建及一条草稿浏览器流程已通过，只说明框架兼容；不能代替新console全路径接受。

全后台新壳中的 Billing 页面组合与残余控件由[界面收敛任务](../../.controller/admin-console/tasks/convergence/billing.md)持有；页面采用共享 AdminPage，集合入口交给后台侧栏，移除旧 BillingFrame 与重复横向菜单。共享 provider 的 ProComponents locale 映射、目录关系表和四套浏览器测试的有限修正已进入交接，完整复验仍由统一后台集成负责。旧独立候选与截图仅保留为实际失败证据，不代表当前新壳已验收。

后续固定候选`/tmp/xsaas-ga-acceptance-20261101`已取得工作台3/3与billing-admin三项E2E通过证据，覆盖异常核对/返回、未来发放排除、降权拒绝，以及目录草稿/关系、预览失效、幂等授予、原履约恢复、调整和撤销；最新完整lint/typecheck亦通过。精确日志与分轮失败/复验范围沿[Billing集成记录](../../.controller/billing-platform/tasks/console-integration.md)，整体结果仍以统一后台集成记录为准，不声称单次全量全绿或覆盖后续新增功能。

通用性边界仍然明确：目录说明从源文件审核发布，尚无在线业务说明发布表单；默认资源注册表为空，业务名称/链接由fork提供；本地readiness不等于Stripe付款成功；未持久入库的Webhook失败不在本工作台完整覆盖内；MRR、税务、折扣、完整现金对账与订阅换购不在本次事实模型中。实际页面仅展示有服务能力的动作。

## 原 Checkout 关联恢复（C3 SOURCE）

入口沿既有购买详情 `/admin/billing/purchases/[purchaseId]`，在原 provider binding 之后显示一个 AntD/ProComponents 恢复区，复用 AdminPage。查看页面与“刷新本地关联”只读原购买、可选准入及保留付款事实摘要；不会自动核对 Stripe 或提交恢复。此路径只经 Billing staff safe-action，不新增公开 API/MCP 或 admin REST 操作。

操作顺序：

1. 先看本地购买 Session、原准入 Session 与付款事实处理状态。未关联、单边关联、双边关联和冲突分别显示；付款事实待处理或已处理不代表关联、权益或返利成功。
2. 明确点击“核对原账号”。可提供有界的原 Session 提示，原账号/模式、查找依据、观察时点、查询覆盖、候选 Session 的状态/付款状态/身份原因由原生服务返回。只有 `verified_original` 给新恢复命令提供唯一原 Session。完整查询未匹配也仅代表该次查询范围；无所属 anchor、缺页、歧义、冲突和 provider 故障保持未确认。
3. 填写原因并提交。浏览器先按安装 origin、当前 staff、原 purchase 和精确 target 在 sessionStorage 保存规范化 body，保留原 Session、原因和请求键，并精确读回；再保存当前尝试标识、精确读回，才可 dispatch。descriptor 限 16,384 字符，不保存密钥或 provider proof。存储拒绝、损坏、超界或读回不符会阻止恢复。每个 read/inspect/recover/replay 都重新核对实时 staff 与资源所属；actor 由服务器会话决定。
4. 如果回包丢失或结果未知，保留原 body/key。刷新只加载本地 descriptor；“重放已保存的原命令”原样发送。不会提供改 key、换 Session、换原因或换 target 的逃口。原生服务读取同 staff/key 的成功 receipt 或重新核对 provider；同键变参拒绝。旧尝试的回复不能覆盖当前保存命令。
5. 成功 receipt 与本地双链确认分别显示。恢复后必要的本地刷新核对 purchase 和可选 admission 均指向回执 Session；刷新失败保留回执并显示本地未确认。再次重放返回原 receipt，不重复写关联审计。

staff 恢复只修原关联，不创建/过期 Session、不退款/取消、不释放 cap、不重新用今日 Catalog 准入。它不调用货币观察入口或付款覆盖入口，不推进返利/发放。签名事件另沿其实际顺序执行：先 `recordMonetaryStripeEvent` 保存货币观察，再核对原 Session/共同关联，之后才由 `processPaymentFact` 推进覆盖；已保留货币观察可以与关联、覆盖或资产未成功同时存在。

| 状态维度 | 有限状态与可见结果 |
| --- | --- |
| 本地关联 | unlinked / purchase_only / admission_only / linked / conflict |
| 付款处理 | no_facts / pending / recorded；事实数量与未处理数独立显示 |
| 明确核对 | 未请求 / verified_original / no_match_in_population / incomplete / ambiguous / conflict / unavailable |
| 原命令 | 未保存 / 已保存待派发 / 未确认 / 原 receipt 成功 / 存储损坏或不可用；未知原样重放 |

验证责任：本 slice 的 scoped unit 覆盖严格有界输入、live-role/target 顺序、保存/读回/尝试关联、原命令重用、旧回复守卫和三语言呈现。`tests/integration/billing-checkout-recovery-admin.test.ts` 是未运行的 D1 SOURCE：真实 native `startCheckout` 经 controlled provider 创建原 Session 后丢回复，再经 admin adapter 明确核对/恢复、原键离线重放，独立读双链/命令/审计且无货币观察、付款事实、发放、grant 或 ledger。其会话和 workspace lookup 为测试端口，实时角色及资源所属规则实际调用原函数；这不是真实 Stripe 证据。

普通 browser SOURCE 的 seed 只表示 UI 状态，覆盖 local/no-anchor/明确 inspect、存储阻止和实时撤权。`runOriginalCheckoutRecoveryJourney` 独立导出供 main 的隔离 Sandbox setup 使用：setup 必须实际运行 native 原提交、保留所属 customer/准入并在真实 Stripe create 返回后丢回复；journey 才访问生产购买详情 → 明确原账号核对 → 原 Session 恢复 → 独立 SQL 检查。可丢弃已提交的成功 app 回包，再刷新原 body/key 重放；丢包必须匹配具名 action 双 header、原 tuple 及实际 DB 成功。真实 D1、浏览器、Sandbox、Vinext/build 和全仓接受均由 main 运行，本 SOURCE 不声称已通过。
