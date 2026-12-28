---
schema: document
status: accepted
description: 通用 JSON 商品与权益目录、支付绑定、发放、原子消费和后台管理的当前模型与验收边界。
links:
  - ../identity/workspaces.md
  - ../src/constants/plans.json
  - ../src/constants/addons.json
  - ../src/lib/billing/entitlements/team-plan.ts
---

# 商品、权益与用量计费设计

> [文档地图](../README.md) · [领域入口](README.md)

模板通过固定版本的商品和权益包表达功能权限、容量、周期额度和积分，通过统一服务端 client 完成检查、预占及结算。个人与共享工作空间共用引擎，资产各自独立。发布后的定义及其依赖不可修改，变化新增版本；旧订单、旧订阅续费和未结预占继续使用原版本，不自动迁移。

本次实现由 [已接受提案](../../.controller/billing-platform/proposal.md) 和 [交付计划](../../.controller/billing-platform/delivery.md) 承接。下文保留已接受的领域规则，精确接口以链接的 TypeScript 契约为准；最终验证结果由 [集成任务](../../.controller/billing-platform/tasks/integration.md) 记录。源码实现和本地验证不代表已经部署或发生真实 Stripe 付款。

## 当前实现与边界

| 责任 | 当前实现及入口 |
| --- | --- |
| 定义与发布 | [目录指南](../../packages/saas-server/src/modules/billing/catalog/README.md)、逐对象 JSON、静态 registry、共享 Valibot schema、不可变历史构建检查；草稿不会自动生效 |
| 权益解析 | [原生契约](../../packages/saas-server/src/modules/billing/entitlements/contracts.ts) 与 [解析服务](../../packages/saas-server/src/modules/billing/entitlements/service.ts) 合并固定版本的历史套餐基线及实际授予；功能并集，容量/兼容周期额度按最大 base 加 add |
| 账本与预占 | [原生契约](../../packages/saas-server/src/modules/billing/ledger/contracts.ts)、[服务入口](../../packages/saas-server/src/modules/billing/ledger/index.ts)：D1 条件写、原子 batch、持久幂等回执、积分批次、周期额度、操作/事件/账本和 bookmark |
| 支付与履约 | [购买契约](../../packages/saas-server/src/modules/billing/commerce/contracts.ts)、[履约契约](../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts)：固定受益者与商品版本、Stripe 绑定、付款事实、周期计划、逐次尝试、幂等恢复、取消与冲正 |
| 业务接入 | [统一 client](../../packages/saas-server/src/modules/billing/README.md)、[资源/容量/用量 adapter](../../packages/saas-server/src/modules/billing/access/contracts.ts)：服务端组合真实业务模块；原始计价和任意实际消费不向公开 API 暴露 |
| 查询 | [用户投影](../../packages/saas-server/src/modules/billing/history/contracts.ts)、消费历史 `/dashboard/billing/history`、[公开 REST 声明](../../packages/saas-server/src/runtime/http/routes/billing-platform.ts) 及其派生 MCP；读取与购买分别使用 billing:read / billing:write |
| 平台管理 | `/admin/billing/catalog` 和 `/admin/billing/workspaces`：草稿创建/复制/验证/导出、绑定就绪情况、工作空间与资源、预览/发放、原履约重试、撤销、积分调整、流水和关联详情 |

继续使用已有 Stripe、Valibot、D1、调度器和后台权限边界，模块位于同一个 Worker。未引入远程计费服务或通用脚本引擎。

原有席位邀请已接入统一有效额度并保留并发条件插入。projects 仍是额度定义，模板没有项目业务模块；其他产品资源必须提供真实归属、计数及原子创建 adapter。模板也不提供虚构的付费业务端点：混合周期额度/积分的真实 D1 接入样例见 [facade 集成测试](../../tests/integration/billing-platform-auth.test.ts)。定义新的 JSON 不能替代这些业务实现。

参考功能/周期额度/积分包和消费 meter 默认停售、不自动发放。它们供扩展和本地验收；现有 Pro 的商业承诺未因示例自动增加积分。新销售需要明确选择固定版本并准备对应 Stripe 绑定。

## 代表场景

| 场景 | 结果与关键分支 |
| --- | --- |
| 购买 Pro | 付款确认后获得指定版本的权益包：功能权限、资源额度、周期积分；试用积分另有明确规则 |
| 年付 Pro | 支付覆盖一年，积分按订阅周年月发放；不能一次发一年积分，也不能每次 webhook 都发 |
| 购买加量包 | 付款成功后一次性发放；异步支付未确认时显示待付款；重复事件不重复发放 |
| 执行付费任务 | 通过权限与权益检查、原子预占、执行、按实际用量结算；并发和重试不超扣 |
| 执行结果未知 | 保留预占并进入核对；超时本身不能证明任务没有执行或没有成本 |
| 管理目录 | 按权益类型编辑 JSON 草稿，验证引用和新销售范围，发布新版本；老订单、续订和预占保留其版本 |
| 管理客户权益 | 查询来源与有效期，发放已有权益包或作有原因的账本调整；不直接改余额 |
| 查看消费与排查 | 用户查看获授权工作空间的消费和预占状态；后台沿订单、发放、任务、账本及事件定位结果，安全恢复失败操作 |
| 个人与团队 | 受益对象是工作空间或其资源；成员身份、支付者、权益受益者分别记录，不继承其他工作空间的订阅 |

## 领域模型与归属

| 概念 | 含义 |
| --- | --- |
| 权益定义 Entitlement | 可检查的能力及语义，例如功能开关、项目上限、每月调用额度 |
| 钱包定义 Wallet | 可消费单位，例如 credits；使用整数最小单位，不与真实货币混算 |
| 权益包 Package | 可复用的发放配方，组合功能、容量、周期额度或积分发放规则 |
| 商品 Product | 可购买的订阅或一次性商品，固定引用权益包版本；Pro 是商品/权益包名，不是用户角色 |
| 计价规则 Meter | 某业务操作消耗什么、如何按可信用量计价，以及所需功能；支持有限的明确策略 |
| 购买与履约 Purchase / Fulfillment | 为哪个对象买了什么版本、是否付款、哪些效果已经发放 |
| 已发权益 Grant | 某个受益对象实际获得的权益、来源、规则版本、有效期和撤销事实 |
| 积分批次 Credit bucket | 一次发放的积分，保留来源、到期日、可用与预占数量，避免只存总余额 |
| 操作与预占 Operation / Reservation | 稳定业务请求、冻结的规则、预占分配、执行和结算状态 |
| 账本 Ledger | 发放、消费、过期、冲正和人工调整的不可变记录；纠错追加记录 |
| 业务事件 Billing event | 持久记录发放、消费及后台操作的状态变化、原因和关联对象；供用户与后台形成不同查询视图 |

定义保存在仓库 JSON；具体购买、授予、余额、预占、流水和业务事件保存在 D1。这里是逻辑对象，不要求每个对象一张表。

受益对象默认是现有 team 租户，也就是个人或共享工作空间。资源专属权益可进一步限定到注册的资源类型及 ID，例如某个项目的导出权限。资源归属必须由服务端验证，不能相信前端传来的 workspaceId。订阅/订单在支付发起前绑定受益对象；支付完成后不再根据用户当时选中的工作空间猜测归属。

授权判定同时包含：资源归属、当前成员/RBAC 权限、凭据 scope、权益、可用额度。计费 client 接收已经验证的调用身份；业务服务仍负责操作本身的授权，不能把一个商品购买结果当作角色授权。

## JSON 目录与发布

已建立如下目录；每个对象文件位于 `<collection>/<id>/<revision>.json`，`manifest.json` 记录发布文件及新销售选择：

```text
apps/starter/catalog/
  entitlements/     # 功能、容量、周期额度定义
  wallets/          # 可消费单位定义
  packages/         # 权益包与发放规则
  products/         # 订阅/一次性商品及固定权益包引用
  meters/           # 业务操作及计价规则
```

每个定义使用稳定 id 和显式 revision；二者共同构成不可变引用，例如 pro@1。草稿可以编辑，发布后的商品、权益包及规则不能覆盖、删除或重新解释；变化只能新增 revision 或新 id。旧订单、已发权益和未结预占继续使用原版本，旧订阅的后续续费和月度发放也继续使用其购买版本，不自动读取 latest。

定义之间的依赖也固定引用 id 与 revision，禁止通过不带版本的别名间接读取最新规则。同一语义 ID 的 kind、单位和资源含义保持一致；若从次数改成金额、改变钱包单位或改变能力含义，使用新 ID，避免不同版本被错误合并。

销售列表与定义分开：销售列表可以调整新购买展示哪些固定版本，或停止某版本的新销售；停售不终止已有订阅，也不改变其价格、权益和履约规则。CI 应阻止修改或删除已发布定义及历史支付绑定。历史规则持续随代码保留，购买和发放另保存关键条款，不能只留下一个将来查不到的版本号。

用户主动换购是单独的交易/订阅变更记录，保留原订单、已发权益及预占。商品若承诺特定消费费率，固定引用对应计价方案版本；加量包只提供资金或额度，不隐式替换主订阅的计价方案。预占还需固定本次实际采用的计价版本，后续结算不会切换到新发布的规则。

用现有 Valibot 定义按 kind 区分的 schema，构建时检查 ID 唯一性、引用、支持的策略、单位、正整数上限、周期和到期规则。输出服务端静态 registry；页面仅获得可公开的目录投影，密钥不进入目录。

增加已支持种类的新权益包，可以只添加 JSON；增加新的计价算法、资源计数方式或权益种类，仍需实现对应 TypeScript 策略、校验和后台编辑表单。JSON 不携带可执行脚本、SQL 或任意表达式。

真实字段和允许的策略以 [catalog/contracts.ts](../../packages/saas-server/src/modules/billing/catalog/contracts.ts) 与 [catalog/schemas.ts](../../packages/saas-server/src/modules/billing/catalog/schemas.ts) 为准。可直接阅读 [一次性积分商品](../../apps/starter/catalog/products/credits-500/1.json)、[积分包](../../apps/starter/catalog/packages/credits-500-entitlements/1.json)、[混合权益包](../../apps/starter/catalog/packages/reference-operations-entitlements/1.json) 和 [混合消费 meter](../../apps/starter/catalog/meters/reference.operation-meter/1.json)。这些都是实际校验、打包和测试的定义。

年付商品可以引用月度发放的同一个包；付款周期由商品决定，发放周期由包决定。增加新种类或算法时，同时更新原生契约、schema、策略和对应编辑表单，不能只添加一个未经引擎支持的 JSON kind。

## Stripe 商品与支付绑定

每个收费商品版本必须存在经过验证的 Stripe Product / Price 绑定；免费基线或纯后台赠送包不强制创建收费资源。权益语义仍由商品固定引用的权益包决定。

支付绑定单独存为服务端环境 JSON/配置，随部署一起加载，不嵌入跨项目复用的商品定义。其身份至少包含 Stripe accountId、mode、内部 productRef 和 Price ID，避免不同账号、sandbox 或 test/live 的资源串用。示意：

```json
{
  "provider": "stripe",
  "accountId": "acct_example",
  "mode": "test",
  "bindings": [
    {
      "productRef": { "id": "pro-monthly", "revision": 1 },
      "stripeProductId": "prod_example",
      "stripePriceId": "price_example"
    }
  ]
}
```

规则与绑定分别保持稳定：同一商品版本在不同 Stripe 账号/模式拥有自己的绑定；某一历史 Price 不能改映射到另一个商品版本。在同一账号/模式中，Price ID 必须能唯一反查到原商品版本。新商业版本创建新的 Price，即使金额相同，也不复用旧 Price 来表示不同权益；同一套餐的月付/年付可共用 Stripe Product，不同套餐分别使用 Product。

setup 负责幂等创建/复用并验证账户、模式、Product 所属、Price 金额、币种、周期及内部版本映射，保留旧绑定。购买就绪状态可为未绑定、待验证、可购买或受阻，属于运行检查结果，不修改已发布商品本体。缺失或冲突绑定时阻止新购买；历史履约不能猜测到最新商品，需要记录受阻并允许核对恢复。metadata 和 lookup key 仅辅助定位与检查，不替代本地购买记录及校验过的对象关系。

当前绑定文件为 [apps/starter/catalog-bindings/stripe.json](../../apps/starter/catalog-bindings/stripe.json)。准备新商品的 Stripe 对象后，使用 `pnpm run stripe:setup --bindings-input <candidate-array.json> --dry-run` 读取并校验已有 Product/Price；移除 `--dry-run` 后追加验证后的本地绑定，保留历史映射。候选项提供 provider、accountId、mode、productRef、productId、priceId；verifiedPrice 由工具从原生目录和 Stripe 对象核对后生成，不能由候选文件声称已验证。这个入口核验已有对象，不自动为任意新增 JSON 商品创建远程对象；原有模板套餐的资源准备仍由现有 setup 负责。

`pnpm run billing:catalog:check` 同时调用 [目录检查器](../../packages/tooling/src/billing-catalog/check.ts) 和 [Stripe 绑定检查器](../../packages/tooling/src/commands/billing-bindings-check.ts)，在构建及 CI 对照原 git 基线，拒绝删除或重映射已发布的历史绑定。离线构建能校验固定条款和历史保留，远程 Price 是否归属当前账号仍由 setup/支付适配器核验。

本地购买、订阅、收据和退款记录按类型保存 checkoutSessionId、customerId、subscriptionId、subscriptionItemId、invoiceId、invoiceLineId、paymentIntentId、chargeId、refundId 等必要外部标识。Webhook 通过这些对象关系定位原购买、工作空间和固定商品版本，并检查签名、账号和模式；不靠当前会话或前端 metadata 决定受益者。异步支付只有真正确认后才能履约。Stripe 密钥和 webhook secret 仍保存在环境 secret。

## 模块边界

当前模块按以下责任组合；精确调用与运行状态以各模块原生契约为准：

```mermaid
flowchart LR
  Editor[后台目录编辑] --> Repo[仓库 JSON]
  Repo --> Build[校验与构建]
  Build --> Catalog[版本化静态目录]
  Business[业务服务 / 后台 / API] --> Client[服务端 billing client]
  Client --> Policy[权益与计价规则]
  Policy --> Catalog
  Client --> Usage[预占与结算]
  Usage --> D1[购买 / 权益 / 积分批次 / 账本 / 操作]
  Stripe[Stripe 已确认付款事实] --> Fulfill[履约与周期发放]
  Fulfill --> Catalog
  Fulfill --> D1
```

建议扩展现有 src/lib/billing，按 catalog、entitlements、fulfillment、usage 组织内部责任；一个公开入口组合它们。Stripe adapter 负责付款事实及对账，D1 adapter 负责原子状态变更。业务不直接修改账本或通过 Stripe SDK 判断功能权限。UI、server actions、REST 和 MCP 调用同一业务服务。

统一 client 是同进程的服务端模块，不要求业务先调用内部 HTTP。若以后公开远程接口，继续从现有 API 声明派生 OpenAPI/MCP；后台发放操作保留独立 admin 权限边界。

## Client 与业务接入

实际入口为 [createBillingClient / billing](../../packages/saas-server/src/modules/billing/README.md)，组合 entitlements、usage、commerce、history 和 admin。业务以进程内服务调用接入，不需要绕内部 HTTP。前台读取和购买校验实时身份、成员/RBAC、资源归属和 API scope；后台 mutation 另校验平台管理员身份。

[usage 引擎](../../packages/saas-server/src/modules/billing/access/usage.ts) 支持 quote、reserve、extend、consume、markStarted、markUnknown、commit、release 和 getOperation。业务注册固定 meter 及可信用量 collector；结算根据原预占固定的 meter revision、周期和实际采集用量计算，前端不能提交单价或任意扣费金额。活动商品选择同语义 meter 的固定版本优先于注册默认；多个活动商品产生冲突版本时拒绝，不能让调用者挑选便宜版本。

[BillingCommand / ReservationCommand](../../packages/saas-server/src/modules/billing/ledger/contracts.ts) 固定 actor、target、requestKey、correlationId 和业务依据。业务任务持久保存 operationId 与 executionId 的联系。后续结算/释放使用原持久执行权限及核对证据；成员被移除或旧资源删除，不应阻止已执行任务结算。新操作仍需当前业务授权。scope、单位、上限、结果判别和失败代码以原生声明为准。

entitlements.check 是只读预检。admitCapacity 由注册的资源 adapter 把上限检查接入资源创建的原子边界；没有 adapter 时明确拒绝。模板只拥有现有席位业务的并发实现，不对任意外部资源作跨存储事务承诺。

积分结算不会每次向银行卡收款。真实货币支付属于 commerce，余额/周期额度消费属于 usage；二者通过履约衔接。

预期拒绝返回有类型的原因，如 feature_unavailable、capacity_exceeded、quota_period_unavailable、insufficient_balance、permission_denied；精确判别联合见原生契约。依赖不可用不能伪装成余额不足。变更结果未知时，调用者用相同 requestKey 查询或重试，不能换 key 再扣一次。

requestKey 的唯一范围包括受益工作空间和操作种类；同 key 同参数返回原结果，同 key 不同参数明确拒绝。保留期必须覆盖任务、重试与核对的承诺，不能短 TTL 删除去重记录后允许再次消费。

## 发放与周期规则

1. 付款确认触发履约，试用/赠送使用单独明确的授予规则。订阅状态变更不等于应再发一份积分，checkout 返回成功页也不是付款凭据。
2. 一次性购买按已确认付款及订单项履约；订阅周期发放按有效的已付覆盖期及包内 schedule 计算。年付只代表更长的已付覆盖期。
3. 逻辑发放唯一键包含购买/订阅项、效果 ID、规则版本、受益对象和授予周期。支付事件 ID 用于收件去重，但单独依赖它无法阻止不同事件重复发放同一周期。
4. 发放规则绑定购买时的商品/包版本。当前 webhook 重新读取最新订阅适合状态同步；新增履约不能据此猜测历史 invoice 的商品版本和覆盖期，必须解析对应付款、订单项、Price 绑定及当时条款。
5. 调度器和请求入口可以调用同一个幂等 ensureDueGrants。以周期和已付覆盖期为事实，不以 cron 是否跑到、是否收到某一种事件为发放依据。漏跑可补齐，乱序不回退，已经过期的历史额度不会重新变成可用。
6. 周期锚点、UTC 边界、月末截断、有效期及结转必须固定。建议月度积分在该授予月末失效；一月三十一日的月周年日按原始锚点在各月截断，不能逐月漂移。加量包在示例中不失效，产品可另选固定有效期。
7. 功能开关按有效授予取并集；容量按最大有效基础额加附加增量；积分按各有效批次累加。周期额度只能在相同单位和周期下合并，不可把月额度、日额度简单相加。

取消订阅时按已承诺有效期终止后续功能/发放，保留购买积分自己的有效期。用户主动升级、降级以新的换购记录及明确生效时间处理，Stripe 金额按比例调整和积分调整分别定义；原订单及已发批次保持不变。发布新版或修改销售列表不会触发这些操作，不得因为一次 subscription.updated 就补发整月。

退款和拒付关联原发放来源，撤销未消费部分；已消费部分进入明确的追偿/欠额或人工处理流程，禁止删除旧流水或凭空恢复已支付成本。模板不能用一个通用 refund 同时假设外部退款和本地冲正成功。

## 发放状态与恢复

支付状态、履约状态、授予的有效性分别表达。“已付款”不等于“权益已到账”，“已发放”不等于“当前仍有效”。退款、争议也不能简单覆盖付款曾经成功的事实。

每次逻辑发放拥有稳定 fulfillmentId，记录受益对象、来源类型和来源 ID、商品/包/规则版本、发放周期、计划时间、各效果、有效期及实际授予引用。重试沿用这个身份；每次尝试另记录开始/结束、执行者、错误分类和结果，不覆盖上次尝试。

| 状态 | 含义与允许动作 |
| --- | --- |
| scheduled | 已确定未来的授予周期/人工发放时间，尚未满足到期或付款条件 |
| pending | 已满足履约条件，等待执行 |
| processing | 执行中，持久记录本次尝试；重复执行仍受效果唯一键保护 |
| retry_wait | 已知可重试失败，记录原因及下次时间；恢复原发放 |
| blocked | 缺少规则/绑定、来源不明或结果需要核对；先修复依据再恢复 |
| succeeded | 全部计划效果已持久提交，可沿引用查看功能授予和积分批次 |
| canceled | 发放已因取消或付款冲正终止；保留原尝试与授予，已发效果另以撤销/冲正事实表达 |

在已付覆盖期内按周期生成应发记录；可见的下一发放时间不代表尚未付款的未来周期已获授权。已发授予的 scheduled/active/expired/revoked 展示状态从生效时间、到期时间及撤销事实统一计算，避免另存一份容易漂移的状态。

同一发放的功能、额度、积分效果及成功事件优先在一个有界 D1 batch 中提交。若确需拆批，记录每个效果的完成状态；只有全部完成才显示成功。支付已确认但发放受阻时，用户看到“已付款，权益处理中”，后台可以沿原发放安全补齐，不能用新赠送绕过旧记录。

## 预占、结算和并发

当前占用、周期用量和积分是不同机制：当前占用在资源删除后释放；周期用量通常不因结果删除而归零；积分按批次消费。不能用一列 remaining 同时表示三者。

预占优先分配最早到期的可用积分批次，再用不过期批次；记录分配明细。可用余额扣除已经预占的部分。有效期内取得的预占可在规定执行窗口内按原条件结算；释放时若原批次已过期，释放部分仍是过期资产，不能重新加入可用余额。

| 状态/事件 | 约束 |
| --- | --- |
| 预占成功 | 尚未执行；确定放弃或执行权限被安全撤回时可释放 |
| 任务获准执行 | 保存任务与预占关系及执行事实；执行方必须使用持久操作 ID |
| 执行成功 | 可信用量在预占上限内，结算并释放差额；重复确认返回同一结果 |
| 确认没有计费用量 | 依照已有执行/供应商契约释放，且后续执行已被阻止；有部分用量则先结算该部分 |
| 超时、断连、执行结果未知 | 转待核对，保留预占；时间经过不证明没有成本 |
| 已结算或已释放 | 相互排斥的终态；迟到结果不能同时再次扣减或恢复执行 |

未知上限的流式任务要预占安全上界，或在继续产生费用前 extend；不能先无限执行再尝试补扣。commit 与 release 竞争时只能有一个成功终态。支付退款使用独立冲正流程。

D1 是硬性准入和账本的权威存储。并发检查、额度写入、操作去重和账本记录必须有实际的原子机制。使用条件 SQL、唯一约束和 D1 batch，并验证条件不满足时所有相关写入都被阻断；batch 中 UPDATE 影响零行本身不会让后续 INSERT 自动失败。不能写成先查余额、再无条件扣减。

容量限制必须与资源创建衔接到真实原子边界，复用现有席位条件插入经验。entitlements.check 只是预检，不能以它代替创建时的并发限制。不同业务资源的计数/创建 adapter 必须证明该保证；不提供伪装成跨外部服务事务的回调封装。

余额可维护同一原子边界内更新的投影，避免每次请求重放全部账本。KV 仅作缓存或展示加速。外部 Stripe、AI 调用和 D1 之间没有分布式事务；采用持久操作、供应商幂等键及核对恢复，而非 catch 中一律释放。

## 消费、发放事件与查询

账本记录额度变化，业务事件记录过程和原因。两者都持久化在 D1；console 输出和 trace 只用于技术诊断，不能充当用户消费记录或后台审计。不可变的是已发布定义及历史事实，取消订阅、权益到期、退款、撤销和纠错仍然允许，并通过新状态与追加事件表达。

事件契约见 [BillingEvent / BillingEventChange](../../packages/saas-server/src/modules/billing/ledger/contracts.ts)。事件携带：稳定 eventId、事件种类及结构版本、聚合对象及其单调顺序、occurredAt/recordedAt、workspaceId、可选资源引用、操作者及身份种类、来源、requestKey/correlationId、相关购买/履约/授予/操作/预占/账本引用，以及对应规则版本。按事件类型另带用量、单位、金额或额度变化、原/新状态、原因和核对依据；禁止塞任意未校验对象。

代表事件种类如下；实际 change payload 由上述原生判别联合限定：

| 范围 | 代表事件 |
| --- | --- |
| 付款与履约 | payment.paid/pending/refunded/disputed/canceled、fulfillment.scheduled/processing/retry_wait/blocked/succeeded/canceled |
| 权益与积分 | grant.issued/revoked/expired、credits.granted/expired/adjusted/reversed |
| 消费 | usage.reserved/extended/started/committed/released/reconciliation_required、billing.<拒绝代码> |
| 后台操作 | 人工发放、撤销、调整及恢复的请求/结果，关联实际效果事件及操作者、原因 |

成功的财务状态变更、对应账本及业务事件必须在同一 D1 原子边界内持久提交。失败尝试记录自己的结果事件，不制造一条成功扣费流水。幂等重放返回原结果，不重复追加同一次成功效果。若之后异步通知其他模块，从持久事件恢复投递，通知失败不丢消费事实。

事件排序使用聚合顺序及稳定游标，时间戳不作为唯一排序键。保留外部事件发生时间和本地记录时间，支持支付事件延迟或乱序。到期日决定权益是否可用；到期事件可由幂等到期处理补齐，不能等事件生成后才停止过期额度消费。记录查询和去重保留期必须一并确定，不得因删日志而允许重扣或重发。

用户消费列表以一项业务操作聚合展示时间、资源、用量、预占、实际扣减和当前状态，详情展开事件时间线及积分来源。reserve、commit、release 不能显示为三笔独立消费；预占不是已扣费，释放也不是现金退款。提供时间、操作类型、资源和状态筛选及分页。

后台沿同一事实查询更完整的关联链：付款/订单 → 发放计划与尝试 → 授予/积分批次 → 业务操作/预占 → 账本与事件。支持从任一关联 ID 进入详情。用户只看到自己或被授权工作空间的业务信息；后台的内部错误、核对资料和操作者备注按权限分开，不暴露密钥、原始提示词或其他租户数据。页面中的余额快照标明当时结果，当前余额另取当前权威状态。

只读 check/quote 默认不生成财务事件；已受理业务操作的额度拒绝、执行失败及待核对状态有持久记录。未授权访问属于安全诊断，不能借写消费日志泄露目标资源。

## 平台后台

当前已交付的操作路径见 [管理实现与验收](../../.controller/billing-platform/tasks/admin-design.md)。针对运营理解、平台查单和异常定位的新一轮改版方案见 [Billing 商业管理后台](administration.md)；新增原生平台查询、目录说明与完整商业后台页面的源码已交接。此前检查与未通过的浏览器证据沿[改版集成记录](../../.controller/billing-platform/tasks/console-integration.md)，剩余完整验收由[统一后台集成](../../.controller/admin-console/tasks/integration.md)承接，不将原实现的旧验收冒充改版验收。

后台是首批闭环的一部分，复用现有支持多语言的管理工具。以对象的查找、查看、操作、状态反馈和追溯组织页面：

| 工作区 | 列表/详情必须回答 | 可用操作及状态限制 |
| --- | --- | --- |
| 商品与权益目录 | 固定版本、组成、销售状态、被哪些商品/交易引用 | 编辑草稿、复制已发布版本为新版本、调整新销售列表；已发布定义只读 |
| Stripe 绑定 | 账户/模式、Product/Price、对应版本、校验结果和购买就绪状态 | 准备或核验新绑定、查看阻塞原因；不能覆盖旧版本的历史映射 |
| 工作空间权益 | 当前能力、容量、有效期、授予来源、积分可用/预占/到期情况 | 预览并发放已有包、撤销具体授予、追加有原因的调整 |
| 购买与发放 | 付款事实、计划效果、逐项结果、尝试历史、下一次周期发放 | 在状态允许时重试原履约、处理阻塞；已发效果不重复赠送 |
| 消费与预占 | 实际用量、计价版本、积分分配、任务状态、事件时间线 | 查询并核对未知结果，按证明进入结算或释放；不提供无依据的一键解冻 |
| 审计与异常 | 谁在何时为何操作、结果、支付未到账/长期待核对等关联记录 | 跳转具体对象处理，恢复动作本身也记录审计 |

人工发放的完整路径是：定位受益工作空间/资源 → 选择固定包版本 → 填写生效时间、有效期和原因 → 预览具体效果 → 幂等执行 → 展示 fulfillmentId 与状态 → 进入详情查看授予和事件。预览与执行共用规则选择器；重复提交沿用同一 requestKey。人工赠送来源明确为 admin，不伪造支付订单。请求已接收、发放中、受阻与已到账分别呈现，切页返回仍能找到原操作及结果。

查询、发放、撤销、积分调整、重试履约和核对操作有各自的服务端权限检查，凭据 scope 继续收窄权限。人工写操作保存操作者、原因、受益对象、原记录和结果；危险操作先显示具体后果并确认目标，后端仍重新验证。撤销授予或负向调整不得删除历史、破坏已执行任务的预占，或把真实支付退款伪装成账本调整。

目录发布路径为：编辑草稿 → 验证 JSON 和引用 → 显示新版本与新销售范围 → 导出 JSON 或生成仓库 PR → CI 校验/构建/部署 → 确认运行版本。老订单及续订规则不迁移。Worker 不能直接修改打包后的仓库文件。若增加保存草稿能力，可以把草稿 JSON 存在 R2，但它不是生产规则来源。仓库写入集成需单独受限凭据，不复用平台管理员会话作为 GitHub 凭据。

新增商品还需 setup 同步并验证对应 Stripe 资源/环境映射后，才能开放购买。目录部署与外部商品准备不是一次原子操作，后台显示就绪状态。已有客户的人工授予和账本调整是 D1 运行操作，可立即生效，仍需要独立授权、原因和审计。

若未来要求运营在后台即时发布所有规则，应另行选择运行时配置来源并定义一致性；这与本方案“JSON 随构建生效”的发布语义不同。

## 交付与验收

1. 固定客户端契约、各 kind 的 schema、不可变引用、Stripe 双向绑定、发放与消费状态及事件结构；把现有套餐/附加包纳入目录，保留已有订阅与席位行为。
2. 实现版本绑定、购买/履约、积分批次、账本、事件和操作状态；在真实本地 D1 上先验证并发、条件失败、重复请求和丢失响应恢复。
3. 同期完成后台人工发放预览/执行/查询闭环，再接入订阅月度发积分及一次性积分包，后台可追踪支付、各次发放尝试和重试结果。
4. 接入一个真实有消费的业务操作作为 reserve/commit/release 使用方，同时交付用户消费列表与后台操作时间线，验证执行失败、未知结果、扩展失败和迟到结算。没有真实项目模块时，不为演示 projects 限额额外制造项目 CRUD。
5. 完成目录编辑/导出发布、绑定就绪检查、撤销/调整/核对等剩余后台路径，以及公开 API/错误文档需要的更新。后台操作和状态证据是交付条件。

必要验收包括：个人与共享资产隔离；RBAC 与权益组合；最后一份余额的并发争用；同请求参数冲突；付款多事件一次发放；重复结算/释放互斥；跨月预占和过期；年付月度发放；取消、主动换购、退款；新版本上架不改变旧续订；历史 Price 唯一反查；缺失/跨账号模式绑定拒绝购买；后台草稿不提前影响线上；账本/事件/状态原子提交；用户消费不重复计数；人工发放、原履约恢复、撤销和调整的结果可追溯。

本地 D1、模拟 Stripe provider 与浏览器流程分别验证持久原子性、provider 对象映射和可操作页面。最终命令与结果见 [集成任务](../../.controller/billing-platform/tasks/integration.md)，领域证据沿交付计划进入各自任务。Mermaid 是结构说明，不作为计费正确性证据。

生产环境仍需要审核并发布源码、应用生成迁移、同步对应 Stripe 资源/签名事件，再做实际 sandbox 端到端付款验收。本次未部署、未应用生产迁移、未新建线上付款；已有应用密钥已由 setup 领域配置，不把“缺少密钥”作为实现未验证的解释。后台导出仅生成仓库文件；没有自动提交仓库或即时发布规则能力。

部分退款进入明确的人工核对状态，不自动计算通用的按比例权益撤销；已消费/预占资金保留事实与处理结果。扩展到新的资源类型、计价算法或现金退款政策时，由其业务模块承担新的原生接口和测试。
