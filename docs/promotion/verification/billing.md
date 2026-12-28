---
schema: document
status: draft
description: Billing消费、独立资产批次、预留结算与配额周期的模型、已有覆盖审查和验证证据。
---

# Billing 状态验证

> [文档地图](../../README.md) · [领域入口](README.md)

本域负责资产如何被可信业务消费，不重写 Promotion 资格、Reward 计划或原来源撤回规则。[共同方法](../../../.controller/promotion/verification/controller.md)与[本域任务](../../../.controller/promotion/verification/billing.md)拥有执行约束；[Billing README](../../../packages/saas-server/src/modules/billing/README.md)、[ledger contract](../../../packages/saas-server/src/modules/billing/ledger/contracts.ts)、[可信用量边界](../../../packages/saas-server/src/modules/billing/access/contracts.ts)为原生依据。新 D1 49例已由总控在候选目录执行通过；旧workbench/fulfillment两轮夹具修复后19例全部通过。本域未启动D1，执行证据见文末；不据此声称完整Stripe或浏览器验收。

## 状态词汇、事件与守卫

`UsageOperation.state` 只有 `reserved / started / reconciliation_required / committed / released`。`usage.extended` 是事件，不是第六个状态；`billing.insufficient_balance` 等拒绝产生持久回执与 declined 事件，不创建已受理 operation。收款配置与 operation 状态独立。

| 对象 | 原生字段/事实 | 业务含义 |
| --- | --- | --- |
| target | workspaceId + 可选 resource.kind/id | 相同钱包定义不能跨 target 支付；workspace 本身不证明授权 |
| source/grant/bucket | sourceKey/sourceKind/sourceId → grantId → bucketId | 每次实际到账有原始来源和 startsAt/expiresAt；不合成一份共享到期 |
| operation | meter、upperBound、charges、settledCharges、correlationId、initiatingActor | 原预留绑定版本、维度、周期和执行身份；settlement 不重新挑最新 rate/window |
| 回执 | target + requestKey，绑定 method 与完整 input | 原命令精确重放返回原结果；改参数返回 request_conflict；成功与拒绝均永久保留 |
| bucket | available / held / consumed / expired / reversed | 存储事实；effective spendable 查询会排除已失效 available，不要求只读查询先写 expiry |
| quota | definition/unit + 固定 period.start/end | 最大 base + 全部 add，再扣该周期 held/consumed；新周期不结清旧周期 hold |

下表每格为**新 requestKey** 的命令结果；同 key 的精确重放先返回原回执，所以不会重复执行本表。`extend` 不降低 upperBound，不改原 charge 维度/周期；`commit` 的 actualUsage 和各维度金额不超已预留；credit 单位不必等于 usage 单位。

| 当前状态 | markStarted | markUnknown | extend | commit | release:never_started | release:stopped_without_billable_usage |
| --- | --- | --- | --- | --- | --- | --- |
| reserved | started | reconciliation_required | reserved | committed | released | released |
| started | invalid_transition | reconciliation_required | started | committed | invalid_transition | released |
| reconciliation_required | invalid_transition | reconciliation_required | reconciliation_required | committed | invalid_transition | released |
| committed | terminal_operation | terminal_operation | terminal_operation | terminal_operation | terminal_operation | terminal_operation |
| released | terminal_operation | terminal_operation | terminal_operation | terminal_operation | terminal_operation | terminal_operation |

`markUnknown` 可记录缺少 started 回执的未知派发结果；重复未知证据使用新 key 仍不增加 hold。未知结果或超时不自动释放；有部分计费事实时走 commit，不用无计费停止证明替代。已知未启动/无计费停止由业务 durable executor 认证，ledger 不自证外部执行结果。

## 不变量与证据边界

1. 每个 bucket 的五个余额分量均为非负安全整数，且 `原 grant.amount = available + held + consumed + expired + reversed`。每一分量等于该 bucket 的 ledger delta 总和；每个 ledger entry 必须关联同 target 的真实 event。
2. 消费优先最早 expiry，再 createdAt，再 bucketId；永久批次最后。未来、到期边界、撤回批次不能新支出；不能返回部分多维 allocation。
3. reserve 从 available 移到 held；extend 只增加差额；commit 用已持有批次结算。返还未用部分：仍有效回 available，过期去 expired，已撤回去 reversed；held 不因时间流逝丢失。
4. 终态互斥：commit/release 只有一个 winner。回执精确重放不新增 operation/event/allocation/扣款；回执里的历史状态可以早于当前 operation 状态。
5. quota window 为半开区间。旧周期结算只影响旧 bucket，旧 hold 在 summary 保留至结算，结算后关闭窗口不混入当前可用 quota。新周期并发只能竞争本周期额度。
6. initiatingActor 固定为最初发起者；恢复 actor 记录在实际事件。客户投影隐藏 evidence/requestKey/correlationId/initiatingActor；后台 allocation 查询保留 bucket → grant → source 链，不重复放大 amount/consumed。
7. 收款 readiness/checkout switch 不清除本地资产，不阻止可信历史 settlement。关闭收款不授予任何额外权限。Promotion 的全局 rewardId/target 绑定由[权益验证](./entitlements.md)拥有；本域 manual-source 隔离测试不替代该证明。

## 现有测试 review 与缺口处置

“已有覆盖”表示已读断言，不代表本轮执行。新 pure unit 的实际结果见后续执行表；真实 D1、全仓检查与浏览器始终由 hazu/总控窗口接受。

| 维度 | 已有覆盖（源码） | 本轮处置 |
| --- | --- | --- |
| 基本分配/最早到期/多维原子拒绝 | [allocation.test.ts](../../../packages/saas-server/src/modules/billing/ledger/allocation.test.ts)；[billing-ledger.test.ts](../../../tests/integration/billing-ledger.test.ts) 的 earliest expiry、all charge dimensions | 补确定性排序、独立有效期及边界纯 unit；PB-BIL-03 补两笔日批次的精确到期结算 |
| 合法/拒绝迁移及终态 | billing-ledger 已有 reserve、extend、unknown、commit/release 路径及部分拒绝 | PB-BIL-01 显式 5×6 表驱动，共30格；每格核对持久 state、余额、拒绝不改资产、原请求重放零新事件 |
| 精确重放/乱序恢复 | billing-ledger 的 identical racing requests 与 source effect dedup | PB-BIL-02 补 reserve→extend→start→unknown→commit 后旧 receipt replay、恢复 actor 与 initiatingActor 分离；PB-BIL-06 补拒绝回执在后续充值后不变成功 |
| 周期与可信窗口 | [usage-policy.test.ts](../../../packages/saas-server/src/modules/billing/access/usage-policy.test.ts) 4例；[calendar.test.ts](../../../packages/saas-server/src/modules/billing/fulfillment/calendar.test.ts)；[billing-platform-auth.test.ts](../../../tests/integration/billing-platform-auth.test.ts) 的 Jan31 原生 facade+collector | 补时间边界/不匹配维度纯 unit；PB-BIL-04 补旧 hold 跨周期仍只能用旧 allocation，不能 extend 借新周期 |
| 并发与原子性 | billing-ledger 的 last balance、identical race、commit versus release、conditional write rollback | 保留既有完整原子性断言；PB-BIL-07 补旧周期 hold 存续时6个独立 D1 session 竞争新周期3个额度 |
| 整数与守恒 | [amounts.test.ts](../../../packages/saas-server/src/modules/billing/catalog/tests/amounts.test.ts)；[reversal.test.ts](../../../packages/saas-server/src/modules/billing/ledger/reversal.test.ts) 大整数；billing-ledger 的 ledger agreement | 纯 unit 补 exact limit/拒绝；所有新 D1 轨迹核对完整五分量、原 grant 总量、ledger/event 链与 operation 实际行数 |
| source 与受益 target 隔离 | billing-ledger 的 workspace/resource identity；[promotion-billing-source.test.ts](../../../tests/integration/promotion-billing-source.test.ts) 的可信来源 owner/取消由 Rewards review | PB-BIL-05 补相同 manual source/key 在 workspace/resource 三个 target 下的独立资产、跨 target not_found 和不可借款；Reward owner 不重复写 |
| 到账/消费/撤回与查询 | [billing-console-assets.test.ts](../../../tests/integration/billing-console-assets.test.ts) 的 allocation lineage；[history/service.test.ts](../../../packages/saas-server/src/modules/billing/history/service.test.ts) safe source；billing-platform-auth 的真实 D1 history | PB-BIL-03 调真实后台 operation/allocation reader，与实际 buckets/grants 和安全 usage mapper 核对；来源撤回由 Rewards 持有测试；未验证浏览器渲染 |
| 收款关闭、历史仍可用 | history/service.test.ts 的 disabled summary+全部历史+授权拒绝；billing-platform-auth 的 disabled D1 machine reads；[billing-fulfillment-stripe.test.ts](../../../tests/integration/billing-fulfillment-stripe.test.ts) 的 checkout stop + receipt recovery + settlement | 保留现有覆盖，不创建假 provider/重复开关实现；总控定向执行相关旧 D1 文件 |

## 新 pure unit 的已执行边界

两个文件由本域新建 headless 子 Agent `billing-state-unit-sevoma`（CLI identity `sevoma`）编写并执行一次，主控已读断言接收，不重复运行。它们调用真实 selector/validator，不复制实现构造预期；纯规则输入不带持久授权上下文，所以不据此宣称 D1 原子性或租户权限已证明。

| 编号 | 新文件与参数化边界 | 结果 |
| --- | --- | --- |
| PB-BA-01 | [billing-state-allocation.test.ts](../../../packages/saas-server/src/modules/billing/ledger/billing-state-allocation.test.ts)：8个时刻跨两个独立 expiry 和后续永久批次，start包含/end排除、输入不变 | 通过 |
| PB-BA-02 | 3种输入顺序同样按 expiry→createdAt→bucketId，永久最后、不改变输入排序 | 通过 |
| PB-BA-03 | 10个金额点：0、精确余额、超额1、MAX_SAFE_INTEGER−1/MAX；分配和精确、每桶不超支/不重复 | 通过 |
| PB-BA-04 | credit+quota 两维全部可付才返回分配，任一不足整体null，3例 | 通过 |
| PB-BA-05 | expired/revoked旧桶的held/consumed仍占原窗口，其他周期不混算，2例 | 通过 |
| PB-BA-06 | quota grant start/expiry精确边界、revoked、definition/unit/period不匹配，8例 | 通过 |
| PB-BA-07/08 | 非法金额5例、0/MAX合法端点2例、非法quota period4例 | 通过 |
| PB-BU-01 | [billing-state-usage-policy.test.ts](../../../packages/saas-server/src/modules/billing/access/billing-state-usage-policy.test.ts)：相邻半开窗口的6个边界时刻 | 通过 |
| PB-BU-02 | 原pinned窗口在4个结算时刻不随当前歧义余额切换，取本次quote amount、输入不变 | 通过 |
| PB-BU-03 | pinned为空、错revision/id/unit/kind、无period、重复/双窗口8例；拒绝后不回退当前余额 | 通过 |
| PB-BU-04 | admission要求精确revision/id/unit/kind/window，5例 | 通过 |
| PB-BU-05 | depleted余额仍选有效窗口，由后续allocation拒绝不足，不自行更换窗口 | 通过 |
| PB-BU-06 | credit+双quota各自选择窗口；少一维整体拒绝；不改输入，2例 | 通过 |

## 原生 usage、目录计价与聚合的覆盖边界

**PB-BIL-01..07 与总控 PB-COMBINED-02 的 ledger.consume 均不能证明 Catalog 计价或原生 usage 服务正确。** 它们验证调用方明确提供 charges 后的账本事实。71个新增 pure unit 的 quote 是 schema 合成输入，也不能充当 `quoteUsage` 或 `createBillingUsage` 集成证据。

原生可信调用链为 `createBillingUsage → getAllowedMeters/selectMeterAuthority → getSummary → selectEntitlements/combineGrantedEntitlements → quoteUsage/calculateMeterAmount → selectUsageCharges → ledger.reserve/extend/consume`；commit先核对原执行身份并查精确receipt，命中则恢复该命令原结果；没有receipt才从原operation找collector，以其可信usage按原meter计价，再固定原quota window进入ledger.commit。`getSummary`读真实grants，先走原生paid/due grant恢复；业务调用者不提交charges、价格或quota period。该commit重放增量的运行状态见下方PB-BIL-14，不继承旧运行接受。

| 层与原生入口 | 已有断言（本轮只读，未重跑） | 新证据/仍留缺口 |
| --- | --- | --- |
| [pricing.ts](../../../packages/saas-server/src/modules/billing/catalog/pricing.ts)：整数 meter rate | [pricing.test.ts](../../../packages/saas-server/src/modules/billing/catalog/tests/pricing.test.ts)：flat零/非零、per_unit、block整块/超1/零；非法usage、rate overflow；exact原revision；quota-only/mixed/no-charge；重复维度与错quota类型 | PB-BIL-08用已发布per_unit双维meter；PB-BIL-09再补flat零/非零、block整块/刚越界的原生quote→reserve→collector commit逐维扣账与重放；新D1已由总控执行通过 |
| 同一pricing模块的货币商品价 | pricing.test 的 quoteProduct数量/金额上限；[resolve.test.ts](../../../packages/saas-server/src/modules/billing/catalog/tests/resolve.test.ts) 的商品quantity/整数amountMinor、旧storefront固定引用 | 商品price/currency与meter debit单位分别验证。真实收款、购买rate覆盖与provider金额一致性属于Payments/Commerce；PB-BIL-08不冒充已购买商品 |
| [resolve.ts](../../../packages/saas-server/src/modules/billing/catalog/resolve.ts)、[entitlements selector](../../../packages/saas-server/src/modules/billing/entitlements/selector.ts)：feature union、max(base)+sum(add) | resolve.test 的capacity/月quota/日quota分离、规范化grants与package preview相同、overflow；[selector.test.ts](../../../packages/saas-server/src/modules/billing/entitlements/selector.test.ts) 的scope/validity/revoked、兼容revision和active grantIds；billing-fulfillment.test 的calendar同窗base10+add3=13源码 | PB-BIL-08查真实published包两次聚合；PB-BIL-10补原生Catalog base10→larger20→add3→larger过期→add过期，实际cap为10/20/23/13/10；已consume11/held8不会在过期后重新得到额度，原hold仍可collector结算；新D1已由总控执行通过 |
| [access/usage.ts](../../../packages/saas-server/src/modules/billing/access/usage.ts)：真实admission/collector | [billing-platform-auth.test.ts](../../../tests/integration/billing-platform-auth.test.ts) 的“manual grant → facade reserve → trusted collected commit”调用createBillingClient/usage原生链、grantPackage、真实quotaWindows、collector、quote-derived扣账与history；后续due-grants+consume切换quota窗口 | PB-BIL-08补直接assert按所选真实meter的rate逐维计算金额、缺feature/非法usage拒绝、max-base聚合与实际余额匹配。旧测试主要核对charge kinds和相对扣减，不代替独立price oracle |
| 原meter、旧window、过期后recovery | billing-platform-auth 的“reservation replay and async settlement survive expiry, membership removal and a new default rate”执行reserve→extend→started，改registered revision、过期并去membership后重放/commit；[usage-policy.test.ts](../../../packages/saas-server/src/modules/billing/access/usage-policy.test.ts) 定向authority/feature guards | PB-BIL-11补同target不同active revisions拒绝、相同revision去重、其他workspace不影响；paid coverage精确结束后只采用仍有效product rate，再全部结束才回registered默认。原operation跨authority变化仍collector结算原rate；新D1已由总控执行通过 |

以上“已有”列是源码审查映射，不单凭映射声称本轮通过；新PB-BIL-01..12共49例已有总控执行通过证据。条件跳过只有 fork 中无匹配的已发布工作区 per_unit双维meter、feature与explicit-grant package；本次PB-BIL-08未跳过。collector为测试注入的可信业务端口，检查传入target/executionId并返回已知2个usage单位；未验证模板之外不存在的业务结果存储或实际provider计量。

## 刷新、过期与组合强要求的增量审查

按总控 #34959/#35318，用风险等价类而非全排列选择轨迹。旧 `calendar.test.ts` 已有 Jan31→Feb→Mar 原锚、12个月覆盖、Feb29年锚和partial coverage；旧 `billing-fulfillment.test.ts` 已有 Jan31两期与calendar base+add，但没有原生 usage 对临界刷新/过期后余额/collector结算的完整链。因此新增以下映射，不能由case数量推断“全状态完备”。

| 共同Task维度 | 已覆盖/新补的真实断言 | 验证层与状态 |
| --- | --- | --- |
| 合法/拒绝状态×事件 | 上方原生5状态×6命令表；PB-BIL-01每格核对真实operation与bucket，拒绝不动资产、同key无新event | 新D1 30格已由总控执行通过 |
| 终态/同异key/恢复 | PB-BIL-02终态后的reserve/extend/commit原receipt、异参request_conflict；PB-BIL-06失败receipt充值后仍失败、新key才新准入；PB-BIL-08/11/12过期或rate变化后旧collector结算 | 新D1已由总控执行通过；旧billing-platform-auth另有原生recovery源码映射 |
| 金额/次数与组合边界 | PB-BA-03/07/08 的0、精确余额、超1、MAX、非法整数/period；PB-BIL-09 flat0/positive与block整块/刚越界；PB-BIL-10额度cap与已用+held交叉，不把max-base、add、available混为一量 | 45 allocation+26 usage-policy pure已通过；新pricing/aggregate D1已由总控执行通过。Promotion campaign次数/预算仍由Core/Rewards验证 |
| 真正刷新与到期 | 新calendar unit完整比较period start/end和clipped startsAt/expiresAt，前1ms/正点/后1ms；PB-BIL-12在边界前只有旧quota grant，正点原生getSummary恢复第二grant、quote选新period，旧hold仍显示、结算不动新额度；最终feature/quotas到期禁止新usage | 新calendar pure52例通过；4条D1轨迹已由总控执行通过：UTC日跨DST日期、UTC月Jan31进闰Feb、Jan31订阅月、Feb29订阅年 |
| 多产品/促销权益组合 | PB-BIL-08 published包重复max-base/feature union/独立credit；PB-BIL-10原生base+larger+add随时间变化；PB-BIL-11产品revision互斥/去重/target隔离。source撤回和真实Promotion组合继续由Rewards及总控PB-COMBINED证据承担 | 新D1已由总控执行通过；这些是规则等价类，不声称任意业务配置组合均执行 |
| 并发 | PB-BIL-07的6个独立D1 session争新周期3额度，旧周期held8不变；旧billing-ledger另有commit/release单终态winner和条件写rollback | 新PB-BIL-07已由总控执行通过；旧D1结果由总控接受记录承担，pure不能代证 |
| 时区 | Billing只有UTC calendar或原订阅instant；pure对春季offset切换/秋季两个01:30的相同absolute instant比较6种模式，D1日窗口按UTC正点切换 | 不把Promotion活动timezone解释为Billing quota timezone；没有改OS时区或声称浏览器当地时间正确 |

新 [billing-state-calendar.test.ts](../../../packages/saas-server/src/modules/billing/fulfillment/billing-state-calendar.test.ts) 由新headless子Agent `veretu` 只运行一次：52例通过。10条固定ISO expected窗口序列覆盖日/月/年、Jan30/31、普通/闰Feb、Mar原锚恢复、Apr30、延迟激活、年界、Feb29跨4年；6种period在刷新±1ms处验证半开窗口；18个offset文本等价组合和18个空/倒置/激活早于锚的拒绝组合。expected不调用被测anchoredBoundary生成。未覆盖MAX_CYCLES/非整数直调、scheduler实际延迟、外部provider计量或UI。

PB-BIL-09..12使用每个隔离测试中经真实 `createCatalogRegistry` 验证的合成Catalog配置，未修改仓库published定义、sale或商业条款；Billing内部服务和D1保持真实。PB-BIL-11只seed明确标为合成且已processed的local purchase/payment事实来检验authority reader，不声称已验证provider收款/事实接入。两种rate revision的unit/scope保持相同；真实应用改变period语义需要新definition ID，测试不会发布改写旧定义。

## 可运行 D1 场景

新增文件：[billing-state-scenarios.test.ts](../../../tests/integration/billing-state-scenarios.test.ts)。全部使用真实 `env.D1_DB`；不 mock 内部 Billing/D1，不连接 Stripe。所有数据为该测试隔离数据库内明确的合成 fixture，使用独立 UUID target，未接实际 provider，不创建生产 entitlement。PB-BIL-01..07的 `billing-state-*` 是 fixture 原生 ledger 引用，非假想业务 API、非已发布 Catalog 包；PB-BIL-08则从当前已发布Catalog选择meter/package进入原生服务。没有绕过要验收的 UI 配置路径。

| 场景 | 前置、事实/命令与结果 | 关联证据 |
| --- | --- | --- |
| PB-BIL-01 | 用户 actor，manual 10 credit；各预设状态下执行6类命令；合法/拒绝30格及精确重放 | operationId、requestKey、event、bucket 五分量、ledger |
| PB-BIL-02 | 预留6→扩8→durable executor started→unknown→commit3；迟到 reserve/extend 回执不改 committed | 原 initiatingActor；恢复 system actor；按 sequence 排列5个 usage events；safe mapper |
| PB-BIL-03 | t0与t0+1天各20 credit，分别2天有效；预留25；恰在第一批到期时 commit10 | 第一批 consumed10/expired10，第二批 available20/held0、原 expiry不延长；后台 allocation总预留25/实际消费10；operation与safe projection一致 |
| PB-BIL-04 | 旧额度10预留8；新 window额度10生效；旧 extend9拒绝；新周期consume4；旧commit3 | 旧 consumed3/expired7；新 available6/consumed4；summary只保留仍有hold的旧窗口，不混期 |
| PB-BIL-05 | 根workspace、其resource、另一workspace分别同manual source/key授5；resource预留5；根尝试6失败 | 三个独立 grantId与精确target；其他target查改该operation均not_found；各bucket守恒 |
| PB-BIL-06 | 余额0时 reserve3失败；后到账10；原key仍失败；新授权执行key可预留3 | 拒绝receipt/declined event只有一条，无失败operation；available7/held3 |
| PB-BIL-07 | 旧窗口held8；新窗口3额度，6个独立D1 session各consume1 | 恰3成功/3不足；旧operation不变；当前consumed3、旧held8；共4个operations且逐bucket ledger守恒 |
| PB-BIL-08 | 当前目录真实per_unit双维meter+explicit包；无feature先拒绝；grantPackage两次；原生getSummary/usage.quote→reserve4→extend6→started；feature到期后新quote拒绝、collector实际2仍可commit | 不传charges；feature union=1、quota max两个base而非相加、credit两批；逐维amount=目录rate×usage，精确meter/unit/pinned window、collector target/executionId、原actor与最终余额/ledger守恒；无可选目录配方才条件跳过 |
| PB-BIL-09 | flat零/非零、block整块/越界4个risk classes，原生quote/reserve/start/collector commit/replay | 固定预期held/settled金额、quota实际usage、余额归还和同key零二次扣账，不用quote结果自证价格 |
| PB-BIL-10 | base10、临时larger20、临时add3顺序生效/到期；consume1→hold8→consume10→临时包过期后新usage拒绝→原hold commit2 | getSummary cap10/20/23/13/10，已用+held未刷新；large bucket consumed12/expired8；当前quota仍无可用额 |
| PB-BIL-11 | 3类多产品状态：不同active revision、相同revision、另workspace；第二coverage到期→第一coverage到期 | 不同rate拒绝meter_ambiguous且无operation；同rate去重/foreign隔离；仍有效产品压过registered默认，全部结束才回默认2；旧operation仍按原rate1结算 |
| PB-BIL-12 | 4类实际刷新时间：UTC day跨DST日期、UTC month跨闰Feb、Jan31订阅月、Feb29订阅年；old consume3/hold4→边界前后quote→新consume1→旧collector commit2→整个grant到期 | 边界前无未来grant；正点新quota全10、旧hold4；原receipt/pinned period不变；旧consumed5/expired5、新available9/consumed1；最终新quote feature_unavailable |
| PB-BIL-14 | commit成功后collector失败/变化或collector+目录移除；同key精确重放；原参数变更、不同operation/执行身份；未提交collector失败后恢复；其他key原拒绝receipt及released终态 | 8例真实D1回归已通过（isolated-integration-1所选4文件84/84之一）：恢复原receipt结果，完整比较actor/reason/evidence等；显式Ledger测量变参仍冲突；operation、bucket、ledger、event与原receipt逐项不变；无receipt不绕过collector，失败保留hold |

PB-BIL-01..07使用可信 ledger 合成窗口，不把1天fixture声称为完整月历验收；PB-BIL-12才经原生Catalog与fulfillment生成固定预期的真实日历周期。PB-BIL-* 是本域子轨迹，可供[案例目录](./scenarios.md)的 PB-WELCOME-02、PB-CHECKIN-01、PB-RECOVERY-01、PB-COLLECTION-01 引用批次/恢复/停收含义。总控新增 [promotion-scenarios.test.ts](../../../tests/integration/promotion-scenarios.test.ts) 的 PB-COMBINED-02 与 PB-WELCOME-01/02 已承担真实资格→Reward→Billing/生成Client路径，本域不重复该流程；其结果由总控接受记录承担。

## 执行与交接

2026-11-03精确commit重放修复由总控在独立固定副本实际验收：`isolated-integration-1`四文件84/84通过，包含PB-BIL-14八例以及既有Ledger、可信执行/权限、联合促销；28个变更TS/TSX的类型感知lint退出0。全项目types仍有两个无关setup-ui fixture错误，不能称整体类型检查通过。设计取舍、清理边界和精确日志见[修复Task](../../../.controller/promotion/verification/repairs/committed-replay.md)。下表旧结果仅对应其原来slice，不相加。

| 工件/检查 | 当前证据 |
| --- | --- |
| 新 allocation/usage-policy 小 unit | 已执行通过：2文件/71例（45 allocation + 26 usage-policy），exit_code=0，615ms；下面保留原输出 |
| 新 calendar 小unit | 已执行通过：1文件52例，exit_code=0，1.75s；下方保留原输出 |
| 新 D1 49例（此前37+本轮12；PB-BIL-08依赖可选published配方） | 总控候选integration-2执行49例全部通过，13.762s，PB-BIL-08未跳过；本域只读核实日志 |
| 旧workbench/fulfillment D1 19例 | 两轮夹具修复后总控integration-billing-legacy-fixed执行19例全部通过；原失败与修复路径见下文 |
| 同次legacy subscription projection | 总控在同次执行subscription-billing.test.ts 22/22通过；三文件合计41/41、20.72s，不计为完整Stripe验收 |
| lint/typecheck/全unit/Vinext/build/E2E/fallow及其他D1 | 本域均未执行；以 hazu/总控唯一窗口接受记录为准 |
| provider/生产数据库/迁移 | 未调用真实 Stripe、未 apply migration、未部署/提交/安装依赖 |

小 unit 精确命令（已执行一次，不需主控重跑）：

```sh
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/billing/ledger/billing-state-allocation.test.ts packages/saas-server/src/modules/billing/access/billing-state-usage-policy.test.ts
```

子 Agent 原始输出：

```text
 RUN  v4.1.11 /Volumes/shanssd/longcode/xsaas

 ✓ packages/saas-server/src/modules/billing/ledger/billing-state-allocation.test.ts (45 tests) 15ms
 ✓ packages/saas-server/src/modules/billing/access/billing-state-usage-policy.test.ts (26 tests) 8ms

 Test Files  2 passed (2)
      Tests  71 passed (71)
   Start at  13:25:02
   Duration  615ms (transform 227ms, setup 0ms, import 454ms, tests 23ms, environment 0ms)
```

强要求增量的小unit命令与子Agent原输出（仅该文件，已执行一次；71旧pure未重跑）：

```sh
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/billing/fulfillment/billing-state-calendar.test.ts
```

```text
 RUN  v4.1.11 /Volumes/shanssd/longcode/xsaas

 ✓ packages/saas-server/src/modules/billing/fulfillment/billing-state-calendar.test.ts (52 tests) 192ms

 Test Files  1 passed (1)
      Tests  52 passed (52)
   Start at  14:56:35
   Duration  1.75s (transform 200ms, setup 0ms, import 230ms, tests 192ms, environment 0ms)
```

新D1的定向复验命令（仅在总控执行窗口，integration-2已完成）：

```sh
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/billing-state-scenarios.test.ts
```

总控 request #37594 的原始证据：`/tmp/xsaas-promotion-final-validation-20261101/integration-2.log:535` 为 `billing-state-scenarios.test.ts (49 tests) 13762ms`；全运行84文件/72通过12失败、843通过52失败2跳过，不是整仓通过。日志1203..1279与1394..1614中，旧workbench5项和fulfillment14项均在checkout准入查询用户时失败，未进入原业务断言。

按该授权仅窄修旧两fixture：在真实隔离D1插入自动ID的已验证、未停用用户、其个人工作区和active owner membership，注册/验证时间不晚于fixture时钟；checkout actorId和后续usage actor保持同一user，target使用该工作区。原Catalog、在售/绑定检查、discount admission、provider替身和全部原断言保留；不seed成功admission或purchase来绕过守卫。首轮补丁为 `/tmp/xsaas-billing-checkout-fixtures-povema-20261101.patch`，已由总控吸入候选并真实复验。

总控 request #38074：`/tmp/xsaas-promotion-final-validation-20261101/integration-repairs-1.log` 中workbench4/5、fulfillment13/14通过。剩余workbench audit仍固定筛选/期望actorId=`member`，现均改为fixture真实actorId；已扫两文件所有member引用，无其他遗留。fulfillment退款用例仅传`status=refunded`、缺少`reversal`证据；原生`processPaymentFact`会保留资产并返回blocked，不是可直接撤销的完整退款。`reverseStripePayment`只有已证明付款归属、captured cash与全额退款相等才产生`requiresReview=false`；本域没有改该守卫或产品源码。

第二轮root窄修给两条退款轨迹共用明确标记的合成可信adapter输出：paid/refund保留同一paymentIntentId、chargeId及coverage，外部测试事实明确captured/refunded均1200，无折扣；不从当前Catalog报价推算实际金额，不声称provider已实测。原`available0/held4/reversed6/revokedtrue`预期保留，另断言返回reversed和持久化退款fact等于原输入。并发退款轨迹先确保持有一笔已发放资产，再竞争paid重放/完整退款；增加bucket数量1，避免空数组every误报通过。精确candidate-relative delta：`/tmp/xsaas-billing-checkout-fixtures-2-povema-20261101.patch`，已由总控吸入并复验。

总控 inform #38318 的实际日志 `/tmp/xsaas-promotion-final-validation-20261101/integration-billing-legacy-fixed.log` 已只读核实：fulfillment14/14（2458ms）、workbench5/5（404ms）、subscription-billing22/22（327ms），合计41/41、20.72s。退款完整证据、动态actor和非空并发bucket断言均通过。本域未启动D1/heavy；Stripe adapter的另一次运行与完整验收归总控记录，不能以123 pure、新49 D1或此次41 D1替代。

不适用：Stripe真实实收/折扣/现金退款归 Payments；奖励计划、来源累计撤回归 Rewards；容量写入并发属于业务 `admission.admit` 的真实资源存储，模板无默认资源；public REST/MCP 不提供可信 reserve/commit，不能为测试捏造客户结算 API；生成 SDK/页面流程由总控与 Browser owner 验收。

## 有限重开：payment_once 与真实续期（#50485）

此前通过结果没有证明“购买包含payment_once credit且真正收到第二张订阅发票”的轨迹。总控N2真实D1暴露`effect_conflict`：once key是purchase-wide，旧selector却按续期窗口重写startsAt/periodEnd/expiry。独立[修复Task](../../../.controller/promotion/verification/billing/payment-once-renewal.md)保留原始once、续期coverage、两类退款和迟到/重放矩阵；不改zarate的整合D1用例或夹具。

本域先以原生payment/fulfillment服务和单元SQLite执行获得8例中7失败的业务RED（快照拒绝控制1例通过），再在唯一`paidEffectPeriods`规则中排除非原anchor的once规划。原发票才授一次；续期不复制、不改原expiry；同一selector让续期退款不选原once。原退款、重放和显式retry继续使用原key及既有终态/撤销守卫。`ensureEffect`、`commerce/payments.ts`不改。另加纯invoice lineage guard并接入native Stripe dispatcher：Session缺原invoice显式拒绝，原/当前invoice必须匹配Session的buyer/subscription/mode，不能把当前invoice当原始证明。单次Checkout的creation anchor和monetary exact-Session/null provenance保持原合同。

初次定向GREEN为8个原生SQLite状态测试和14个纯lineage测试，共22通过（exit0，6.44s）；它不是真实D1/provider执行。原始/续期付款逆序、原始/续期完整退款、原退款先于paid证明、原expiry与快照冲突守卫已有实际断言；JSON表达式索引和Cloudflare并发不由该单元适配器证明。总控#50709另已留存真实Cloudflare D1 RED：两个N2轨迹均在第二发票报同样effect_conflict。最终D1 GREEN、provider、浏览器和整仓验收仍待总控，不能沿用旧通过记录宣称本修复已接受。

定向unit回归加入既有source-selector后为3文件/37通过（8状态+14lineage+15来源selector），exit0、4.85s；五个改动TS文件的文件级type-aware Oxlint也exit0。原生owned subscription Checkout缺原Session.invoice时使用同一个显式拒绝；未归属的无invoice Session仍忽略。dispatcher实际接线、真实D1与provider结果待总控验收，本域未执行。


## once 退款、到期与逆序的真实 D1 已验（#51158/#51509）

总控#50967已吸入前述finite修复并执行真实D1：combined6、nativeStripe14、原fulfillment14，共34/34通过，29.21s；原日志`/tmp/xsaas-promotion-final-validation-20261101/integration-billing-once-n2-main-green-1.log`。两条N2续期RED现已GREEN；此结果没有证明once原退款/续期退款/到期逆序的D1状态轨迹。

[本轮独立Task](../../../.controller/promotion/verification/billing/payment-once-renewal-d1.md)与[billing-fulfillment.test.ts](../../../tests/integration/billing-fulfillment.test.ts)新增3条有限源码场景，原14测试及断言逐字保留：never原once在续期全退款后完整不变；after_days7在expiry−1ms/t/+1ms不提前/延后到期、续期不延长、晚原退款及重放/retry/due/recover不复活；原退款先到、续期paid及迟到原paid只留下原once canceled/null grant，续期资产独立保留。使用真实actor/个人workspace/owner、native Checkout和processPaymentFact，只有外部provider受控；可信adapter PaymentFact不等于真实Stripe webhook证据，无金融事实SQL seed。

模型区分live spendability与raw账本分类：原生汇总在expiry正点排除once，raw可保持available10；renewal funding不清扫它。晚原coverage退款把未清扫raw10转reversed10/expired0并revoked；parent#51404已接受该预期。source/fulfillment/grant/bucket保持原身份及expiry，五分量逐项与ledger deltas相等且合计10；receipt原scope/anchor/coverage和完整事实不变。不能以raw available10判断过期资产仍可消费，也不能要求未执行的清扫凭空产生expired10。

SOURCE交接时原14逐字保留校验、文件级type-aware Oxlint（52.42s）和绑定冻结候选源码/ambient声明的tsrs语义检查（4.06s）均exit0；17条当时尚未执行。源码补丁、精确路径与静态日志保留在`/tmp/xsaas-promotion-final-validation-20261101/billing-once-d1-source*`。

总控#51509已完成真实D1接受：`pnpm run test:integration tests/integration/billing-fulfillment.test.ts`在候选实际exit0，原14+新3共17/17通过、无失败/跳过；outer37.758s、Vitest26.45s、tests9029ms。本域只读核实[原始日志](/tmp/xsaas-promotion-final-validation-20261101/integration-billing-once-d1-main-1.log)、[执行结果](/tmp/xsaas-promotion-final-validation-20261101/integration-billing-once-d1-main-1.result.json)与[三路径实际吸入回执](/tmp/xsaas-promotion-final-validation-20261101/billing-once-d1-source-actual-absorption.json)（check/apply exit0、3/3与root逐字一致）。三条once状态轨迹及原14回归均已通过，本finite Task完成；17不与旧34/49累计，也不代表所有Billing配置均已验。

本次真实Cloudflare D1使用原生Checkout/payment/fulfillment/ledger服务，外部provider仍受控，输入为合成可信adapter PaymentFacts；结果不替代远端Stripe实际结账、webhook、收款或退款验收。Povema本次仅作两文档收口，未改source、未重跑测试或运行重检查、未写候选；全域和远端验收仍归总控。
