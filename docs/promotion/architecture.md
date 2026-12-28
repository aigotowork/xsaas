---
schema: document
status: active
description: Promotion领域职责、契约供应关系、完整用户/运营流程与集成证明义务。
links: [README.md, design.md, ../../.controller/promotion/controller.md]
---

# 架构、契约与流程

> [文档地图](../README.md) · [领域入口](README.md)

本页表达本轮实现的统一视角。目标与当前支持不同：契约已发布不表示持久实现、界面或真实Stripe已经验证。领域原生声明是精确接口唯一来源，下表记录其入口和消费关系；具体支持由领域文档与验证证据补齐。

持久化分层见 [Promotion Repo](../../packages/saas-server/src/modules/promotion/repository/README.md) 与 [能力组合](service-composition.md)：Repo 唯一声明存储能力并实现 SQL/batch，领域保留规则、选择和恢复，application 注入会话及跨域能力。

## 领域与模块

```mermaid
flowchart TB
  subgraph Interfaces[调用界面]
    Customer[用户中心与购买]
    Admin[促销运营后台]
    Machine[公开API与独立Admin API / MCP]
  end
  subgraph Promotion[同进程 Promotion]
    Campaign[Campaigns 活动版本]
    Claim[Claims 领取与名额预算]
    Engagement[Referrals / Onboarding / CheckIns]
    Codes[Codes 权益兑换码]
    Rewards[Rewards 计划与恢复]
    Discounts[Discounts 优惠资源与选择]
  end
  Auth[Auth / Personal Workspace] --> Engagement
  Customer --> Engagement
  Customer --> Codes
  Admin --> Campaign
  Admin --> Discounts
  Machine --> Engagement
  Machine --> Campaign
  Campaign --> Claim
  Engagement --> Claim
  Codes --> Claim
  Claim --> Rewards
  Rewards --> Billing[Billing Catalog / Fulfillment / Ledger]
  Discounts --> Commerce[Commerce 购买与可信成交]
  Commerce --> Stripe[Stripe Coupon / PromotionCode / Discount]
  Commerce --> Rewards
```

箭头代表服务调用或可信事实供给，不代表部署边界。后台、用户、API有不同授权入口但复用同一规则服务。Promotion不直写积分余额，不接管Auth身份、不用Stripe订阅角色代替管理员权限。

| 领域主控 | 拥有 | 提供给其他域 | 明确边界 |
| --- | --- | --- | --- |
| Core | 活动与版本、领取、兑换码/批次、D1次数预算、Promotion schema | 稳定规则/claim/Reward身份，原子准入，活动与领取读取 | 不执行Stripe，不复制包的到期规则 |
| Engagement | 邀请归因、默认新人礼包、签到、注册/验证来源接入 | 可信注册/验证/归因事实、个人空间受益、用户进度 | 无邀请码也能入默认礼包，登录不等于注册 |
| Rewards | 固定/有限周期奖励规划、Billing promotion来源与数量发放 | 原来源的履约、进度、恢复与冲正 | 不把赠送伪装成已付款或管理员操作 |
| Commerce | Stripe优惠资源生命周期、两条结账入口、成交/退款、返积分 | 可用优惠、实际Discount、可信金额和规范化付款身份 | 不由analytics或标价猜测返利 |
| Surfaces | 运营和用户界面、读模型、公共/管理员API | 授权且安全的操作/查询接口 | 不在UI重复资格、金额或限制规则 |
| 总整合 | 共享schema/config/scheduler/API注册、迁移与文档 | 完整组合与接受证据 | 不用源码存在代替D1/浏览器/Stripe验收 |

## 原生契约地图

| 边界 | 声明与实现位置 | 调用者 | 契约责任；实际接受见验证总览 |
| --- | --- | --- | --- |
| 共享值、活动与领取 | [contracts.ts](../../packages/saas-server/src/modules/promotion/contracts.ts)、[campaigns/index.ts](../../packages/saas-server/src/modules/promotion/campaigns/index.ts)、[claims/service.ts](../../packages/saas-server/src/modules/promotion/claims/service.ts) | 所有Promotion域、授权surface | 版本、来源与共享人口的原子准入 |
| 邀请用户查询 | [referrals/contracts.ts](../../packages/saas-server/src/modules/promotion/referrals/contracts.ts)、[service.ts](../../packages/saas-server/src/modules/promotion/referrals/service.ts) | 用户中心、account API | 固定归因与本人脱敏查询 |
| 新人参与与恢复 | [onboarding/contracts.ts](../../packages/saas-server/src/modules/promotion/onboarding/contracts.ts)、[service.ts](../../packages/saas-server/src/modules/promotion/onboarding/service.ts) | Auth可信来源、独立恢复任务、用户查询 | 密码/Passkey/Google真实注册和验证batch已接 |
| 签到状态/领取 | [check-ins/contracts.ts](../../packages/saas-server/src/modules/promotion/check-ins/contracts.ts)、[service.ts](../../packages/saas-server/src/modules/promotion/check-ins/service.ts) | 用户中心、account API | 自然日/滚动周期与Core原子领取 |
| 权益兑换码/批次 | [codes/contracts.ts](../../packages/saas-server/src/modules/promotion/codes/contracts.ts)、[service.ts](../../packages/saas-server/src/modules/promotion/codes/service.ts) | 用户兑换与后台管理 | 真实批次/码和原子领取；不公开任意ClaimInput |
| 奖励与有限周期 | [rewards/contracts.ts](../../packages/saas-server/src/modules/promotion/rewards/contracts.ts)、[service.ts](../../packages/saas-server/src/modules/promotion/rewards/service.ts)、[Billing来源](../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts) | Engagement承诺、Commerce、用户和管理员查询 | 原来源异步履约/取消/hold/累计冲正 |
| Stripe资源与优惠 | [resources/contracts.ts](../../packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts)、[checkout/contracts.ts](../../packages/saas-server/src/modules/promotion/discounts/checkout/contracts.ts) | 运营后台、两种结账 | 持久资源操作、远端核验与优惠准入 |
| 可信金额、返积分与订单 | [facts/contracts.ts](../../packages/saas-server/src/modules/billing/commerce/facts/contracts.ts)、[referral-payments/recovery.ts](../../packages/saas-server/src/modules/promotion/referral-payments/recovery.ts)、[orders/contracts.ts](../../packages/saas-server/src/modules/billing/commerce/orders/contracts.ts) | webhook、只读历史恢复、用户订单 | 独立持久事实与逐笔投影；不以Analytics为来源 |
| HTTP机器接口 | [public/promotion.ts](../../packages/saas-server/src/contracts/public/promotion.ts)、[admin/promotion.ts](../../packages/saas-server/src/contracts/admin/promotion.ts) | 外部SDK/CLI与MCP | 两独立root/router/scopes，同源生成Client |

表中链接均指向实际源码；它们的存在不证明部署或完整接受。跨域接入消费原生声明，不从本页复制另一套DTO。客户和后台分别通过各自授权facade组合领域服务，没有额外微服务或通用规则引擎。

共享入口已接[typed config](../../apps/starter/config/definitions.ts)的新参与开关（默认false）、[root schema](../../apps/starter/db/schema.ts)的16表以及[调度器](../../packages/saas-server/src/modules/scheduler/worker.ts)的三项动态恢复：onboarding最多20账号、Rewards最多50条、付款返积分最多5买家。各任务独立结算错误，当前tick的now在边界转为UTC毫秒；已有资格/资产恢复不依赖新参与或Stripe收款开关。

## 显式组装与生命周期

[Promotion原生入口](../../packages/saas-server/src/modules/promotion/README.md)保留独立Campaigns、Claims、Codes、Engagement、Rewards、Discounts与付款返利能力，factory返回各自native interface。store、access、开关、clock和跨域能力为必传依赖；服务不读取默认runtime、environment、会话或配置。D1 adapter保留领域batch，不以通用CRUD拆散Claim/Reward、发布CAS/release、issuance request或receipt/source closure。

[应用入口](../../packages/saas-server/src/composition/promotion/index.ts)负责选择D1与Catalog；[Rewards组装](../../packages/saas-server/src/composition/promotion/billing.ts)适配Billing grant/hold/revoke/reverse和原来源资产；[恢复组装](../../packages/saas-server/src/composition/promotion/maintenance.ts)提供可信支付历史与三项scheduler回调。[Auth组装](../../packages/saas-server/src/composition/promotion/accounts.ts)注入验证开关、原时钟与提交后唤醒，保留user/registration/first-verification同batch；个人空间建立消费Workspaces的native能力。

[Customer facade](../../packages/saas-server/src/modules/promotion/customer/contracts.ts)只消费注入的access和native能力。cookie读的React cache在[application](../../packages/saas-server/src/composition/promotion/customer.ts)，bearer及mutation重新读取live身份；[Admin facade](../../packages/saas-server/src/modules/administration/promotion/contracts.ts)逐操作调用AdminIdentity，权限先于原请求恢复和lazy provider。两个router只消费context，父应用在operation guard之后构造服务；实例随request/task结束，不将D1 session或actor放入全局graph。

组装描述本身不构成运行接受。各轮源码与检查、D1、浏览器、provider的实际对应关系见[验证总览](./verification/README.md)；后续root变化不自动继承固定候选结果。

## 新人默认礼包与邀请：同一注册的两种资格

```mermaid
sequenceDiagram
  participant U as 新用户
  participant A as Auth
  participant E as Engagement
  participant C as Core
  participant K as Scheduler / 授权重试
  participant R as Rewards / Billing
  U->>A: 注册（可选邀请码）
  A->>E: 持久新账号事实与固定归因
  U->>A: 首次完成验证
  A->>E: 可信验证与个人空间就绪
  E->>C: 默认新人礼包准入（无需邀请）
  C-->>E: 原Claim与固定规则 / 奖励
  opt 有合格邀请且组合策略允许
    E->>C: 独立邀请奖励准入
  end
  E-->>U: 参与结果与原承诺进度
  K->>R: 按到期原奖励身份履约
  U->>R: 经授权查询读取原奖励与资产
  R-->>U: 发放状态、实际资产到期与下一周期
```

注册事实、验证与空间就绪分别保留，允许失败后从持久来源恢复；图中顺序不声称跨外部操作有事务，验证返回也不承诺已同步到账。三个入口密码、Passkey、Google使用同一规则；已有账号登录和重复验证不会建立新注册资格。邀请奖励的可信触发身份与邀请人受益身份不同，服务端分别验证，不能强制所有奖励的actor就是beneficiary。

周期礼包在首次参与时固定campaign revision、package ref、原始锚点、频率、次数/结束条件、每笔有效期与补齐政策。未来恢复沿这些条款计划原发生期；活动改版和cron延迟不延长有效期、不制造新一轮新人资格。

## 权益兑换与签到

```text
可信账号 → code解析 / 周期计算 → 资格预览
→ D1条件准入（Claim + 次数/预算 + Reward计划）
→ 原Reward履约 → 资产/到期与结果查询
```

预览不占用且不保证稍后还有名额。真正兑换的码/批次次数与Claim/Reward在同一个实际原子边界，不能先把码标已用再调用一个可能失败的领取；也不能先发包后扣码次数。受理成功但发放失败保留原Claim，恢复它而非把名额归还后让用户重领。

## Stripe优惠准备与运营

```mermaid
sequenceDiagram
  participant O as 管理员
  participant S as Admin Surface
  participant D as Discount Resources
  participant DB as D1 操作与绑定
  participant P as Stripe
  O->>S: 保存未绑定优惠的草稿，取得活动ID
  S->>D: 读取已验证账号/环境与可选商品、Coupon
  O->>S: 编辑优惠规则与码，目标活动版本自动带入
  S->>D: 授权准备优惠（稳定request key）
  D->>DB: 保存精确参数和准备操作
  D->>P: 创建/读取Coupon与Promotion Code
  P-->>D: 远端身份与实际条款 / 结果未知
  D->>DB: 记录核验绑定或待核对状态
  D-->>S: 可使用 / 准备中 / 待核对与恢复动作
  O->>S: 绑定已核验资源，发布并激活 / 查询原操作
```

运营完整路径在本系统完成。首次账户凭据和必要权限仍属于项目setup，不能把“能填一个Stripe ID”当作已具备后台创建能力。已有对象支持按明确account/mode读取核验后导入；远端漂移显式显示，未核验或不兼容的条款不开放新优惠。

草稿允许`checkout_discount`暂缺整个`checkoutDiscount`绑定；发布和启用必须存在完整、对应目标campaign/revision/rule且ready的资源。不存在伪造操作ID或先去Dashboard创建才能建草稿的前置条件。只读context和表单选项正在补齐，具体支持和操作步骤以[界面说明](./surfaces.md)及[折扣手册](./playbooks/stripe-discounts.md)为准。

Coupon描述折扣配方，Promotion Code描述输入码与兑换限制，Discount是实际采用结果。 原始Checkout关联核对复用创建时的折扣选择器：选择Promotion Code时Session可只回显原Code而Coupon为空，父Coupon由原已核验的不可变Code关联及准入快照证明；若Session返回非空父Coupon仍必须匹配。直接Coupon、无折扣分别按各自原始选择核对，额外折扣或期限变化不会被实际付款状态豁免。更新配方生成新规则/对象；暂停码限制新使用，不追溯删除既有订阅折扣。操作参数与远端幂等身份持久，超过provider幂等保留能力的未知创建不盲目重建；优先沿稳定对象身份读取核对，否则保留待核对。

## 购买折扣与返积分

```text
商品/码/活动 → 服务端优惠决定 → 购买条款快照
→ Stripe创建Checkout或订阅 → 可信付款/退款明细
→ 保存实际优惠与规范化收款 → 固定邀请参与条款下判定返积分
→ Reward → Billing → 用户查询 / 后台核对
```

新商品Checkout与现有套餐Subscription/Payment Element都调用优惠服务，但各自provider适配和实际成交形态仍分开。成功返回页不证明付款，折扣后零元完成与实际收款分别表达，零元不产生现金返积分。付款重试通知、账单多行与月度权益履约不重复计算付款次数。

邀请的已接纳条款在固定`[startsAt,paymentsUntil)`继续兑现；`paymentWindowSeconds`从首次验证锚定，campaign.endsAt仅停止接纳新用户。不能因暂停或版本更新读取latest改变比例/前N次。退款按原Reward和累计合格净收款处理，部分退款无法分摊进入核对，不猜测。

## 一致性与权限的证明义务

| 保证 | 实现责任 | 需要的证据 |
| --- | --- | --- |
| 最后一份名额/预算不会双领 | Core条件SQL、唯一约束、D1 batch关联条件 | 真实D1并发与UPDATE零行后的所有效果阻断 |
| 重试不重复到账 | Reward来源身份 + Billing参数回执/效果唯一键 | 发放提交成功但回包丢失后的真实重放 |
| 新人/日签到不因改版重领 | 稳定rule key与非revision资格身份 | 同用户同周期跨revision测试 |
| 有限周期无漂移/复活 | 固定原始锚点和历史startsAt/expiry、bounded恢复 | 月末/闰日/漏期/截止后的planner及D1证据 |
| Stripe未知创建安全恢复 | 持久操作、稳定provider身份、核对能力与保留期限政策 | fake-provider丢响应/重复请求；明确sandbox后真实资源验证 |
| 邀请人不能看到他人订单 | 独立个人受益、脱敏query、scope/audience隔离 | 用户/团队/管理员的权限负例与浏览器/API验证 |
| 配置关闭不吞资产/承诺 | 新准入开关与历史/recovery分别判定 | 未启Stripe可读赠积分；关闭后恢复原Reward |

以上是本轮验收义务，未附实际测试结果之前均不能声明全部通过。

## 五域协作：当前调用与事实所有权

本节补充促销、权益、支付、计费、权限的整体审查。源码基准为隔离候选 `/tmp/xsaas-promotion-acceptance-20261101`；工作区其他并行改动不自动纳入结论。这里追踪关键接口与正常、拒绝、未知结果、恢复流程，不声称逐行审计全仓。当前实现、发现的问题和后续设计分别表达；实际测试接受仍以[验证总览](./verification/README.md)为准。

```mermaid
flowchart TB
  U[客户 / 管理员 / SDK] -->|命令与查询| A[权限入口：live身份、role、audience、scope、target]
  A -->|可信actor与目标| P[Promotion：活动、参与、Claim、Code]
  A -->|管理员命令| D[优惠资源：持久操作与Stripe绑定]
  A -->|购买命令| C[Commerce：购买条款、Checkout]
  D -->|创建 / 读取 / 核对原对象| S[Stripe]
  C -->|固定参数与幂等身份| S
  S -->|签名事件 / 受信读取| F[Commerce：付款、退款事实与历史完整性]
  F -->|冻结参与条款下的资格判定| R[ReferralPayments：决定与原始奖励身份]
  R -->|事实授权| P
  P -->|原子保存领取与奖励承诺| W[Rewards：原始发生期与恢复]
  W -->|固定source、包版本、数量、时间| B[Billing Fulfillment]
  F -->|原购买与coverage| B
  B -->|原子资产与流水| L[Ledger：Grant、Bucket、Event、UsageOperation]
  L -->|当前有效资产| E[Entitlements：能力、容量、配额]
  A -->|业务操作权限与目标| X[业务应用：持久执行记录与用量采集]
  E -->|准入条件| X
  X -->|reserve / start / unknown / commit / release| L
  K[Cron / 受信恢复] -->|各自有界推进，无兄弟任务顺序保证| R
  K --> W
  K --> B
  A --> Q[按角色授权的查询与状态投影]
  R -.原返利事实.-> Q
  W -.承诺与资产结果.-> Q
  F -.原订单与实际金额.-> Q
  L -.资产与消费结果.-> Q
```

实线表示调用或受信事实供给，虚线表示读取。五域是同进程职责边界；目录名不等于独立服务。权限约束每个外部入口；恢复任务改用持久工作身份与可信系统来源。查询投影不决定资格，测试收集器不拥有生产规则。

| 领域 | 唯一拥有的决定与持久事实 | 消费其他域的契约 | 不能据此推断的结果 |
| --- | --- | --- | --- |
| 促销 | 活动版本、资格来源、领取、名额/预算、码次数、冻结Enrollment | Auth可信事实、Commerce规范化付款、原生包引用 | Claim受理不代表积分可用；活动改版不产生新人或同周期第二次资格 |
| 权益计划与履约 | Reward发生期、固定数量与包版本、发放/hold/撤回进度；Billing拥有实际Grant | Core承诺、Billing source命令与资产读取 | Reward成功不表示今天仍有余额；某批到期不改变后续批次 |
| 支付 | Stripe资源操作、购买、原始收退款与实际折扣、扫描范围/完整性 | 促销优惠决定、Billing目录、provider账户/模式 | Webhook到达不证明历史完整；Checkout创建不证明已支付 |
| 计费 | 包效果、有效权益聚合、积分/配额批次、预留与结算及守恒 | 固定购买/奖励来源；业务执行的可信用量证据 | 有积分不代表有staff权限；reserve不是消费完成；超时不是零用量 |
| 权限 | live用户/成员/staff、凭据audience与scope、资源归属 | 业务操作规则、Billing能力/额度、持久执行所有权 | 付费不提升管理员身份；退出团队不允许重复执行，也不抹去既有结算责任 |

计费与权限的原生入口补充：[Billing整体契约与业务接入](../../packages/saas-server/src/modules/billing/README.md)、[授权目标](../../packages/saas-server/src/modules/billing/access/authorize.ts)、[可信usage](../../packages/saas-server/src/modules/billing/access/usage.ts)、[Ledger契约](../../packages/saas-server/src/modules/billing/ledger/contracts.ts)、[Entitlements契约](../../packages/saas-server/src/modules/billing/entitlements/contracts.ts)。默认模板未注册任意业务用量采集器；参考meter的测试通过不证明所有未来产品都已经接好计费。

## 跨域“完成”的不同含义

不能用一个success或HTTP 200压平以下事实。原生契约保留各自状态；这张表解释含义，不建立第二套状态枚举或DTO。

| 已发生的结果 | 权威来源 | 下一步仍可能缺少 |
| --- | --- | --- |
| 优惠资源操作已保存 | Resources操作与固定request/provider key | provider写入、未知结果核对、实际条款核验、ready绑定 |
| 报价已返回 | 服务端优惠预览 | 原子准入与名额、Checkout、实际付款；预览不占名额 |
| 购买已受理 / 付款已观察 | Purchase / 可信PaymentSnapshot | 实际金额完整性、coverage履约、首N笔历史证明 |
| 原Session关联已恢复 | 原purchase/admission与同批成功命令/audit | 原付款事实、coverage履约、邀请返利与资产；链接不代表付款 |
| 历史扫描complete | Commerce历史的范围与completeThrough | 必须覆盖本次paidAt；并非“所有未来付款都完整” |
| 返利waiting / eligible | ReferralPaymentReceipt及固定originalAward | Claim可能拒绝或未链接，Reward可能未履约 |
| Claim与Reward已持久 | 同一Core D1准入边界 | Billing source、fulfillment、grant与bucket |
| Reward / Fulfillment成功 | 原生履约回执 | 实际Grant可能已到期、撤回或被消费；需另查当前可用量 |
| 资产当前有效 | Entitlements与Ledger按当前时间投影 | 业务操作权限、meter可用性、实际预留/消费准入 |
| UsageOperation committed / released | Ledger原操作与可信执行证据 | 不能重新结算或改用另一目标；退款/纠正是独立命令 |
| scheduled处理结束 | Worker等待的本轮任务 | 各域可能未到期、未选中、失败被隔离、只推进一页，或需下轮处理 |

Reward的`status`、`displayState`和`assetExpiresAt`已分别表达发放与资产状态，见[契约](../../packages/saas-server/src/modules/promotion/rewards/contracts.ts)与[投影](../../packages/saas-server/src/modules/promotion/rewards/projection.ts)。`credited`描述原资产生效，消费后的剩余额度仍以Ledger为准，不能用于绕过消费准入。

## 成交到返利：成功、未完成与恢复

```mermaid
sequenceDiagram
  participant S as Stripe
  participant C as Commerce
  participant K as Scheduler
  participant R as ReferralPayments
  participant P as Core / Rewards
  participant B as Billing / Ledger
  S->>C: 原始签名付款事件
  C->>C: 保存可信付款、实际优惠与购买事实
  C->>B: 原购买coverage与包效果
  K->>R: 选择有缺失/新事实/已到期的买家，有界推进
  R->>C: 推进历史扫描，读取完整性与付款
  alt 历史未完整覆盖paidAt
    R->>R: 保存review及下次允许恢复时间
    Note over K,R: 本轮返回不代表扫描完成；后续唤醒继续原扫描
  else 事实充分
    R->>R: 固定Enrollment下计算首N笔、现金、成熟时间
    R->>P: 按原付款身份原子准入
    P-->>R: 原Claim / Reward或明确拒绝
    Note over R,P: waiting受成熟时间约束；晚到可直接eligible
  end
  K->>P: 独立的到期Reward恢复
  P->>B: 原source履约 / hold / 累计冲正
  B-->>P: 原fulfillment及实际资产状态
  Note over K,B: 原生三个sweep并发；图中排版不赋予它们执行顺序
  opt 新退款、争议或回复丢失
    S->>C: 原付款新证据
    K->>R: 用原身份重读并恢复
    R->>P: 仅原奖励来源，绝对累计撤回量
    P->>B: 不扣其他来源；无法证明的部分保持核对
  end
```

实际webhook顺序由`handleCommerceStripeEvent`拥有：先`recordMonetaryStripeEvent`保留货币观察，再按支持的原购买事件核对关联并调用`processPaymentFact`推进coverage/权益。后者成功前，前者可能已经保存；不承诺整条事件处理同一事务，也不把“已有货币观察”当作权益发放成功。C3共享关联核对在这条链中位于coverage推进之前；运营的`recoverCheckoutLink`只写关联/命令/audit，不调用这两个付款入口。

当前生产接线中，付款事实入口不直接完成返利链；返利由scheduler恢复发现。[history.ts](../../packages/saas-server/src/modules/billing/commerce/facts/history.ts)每次通常处理一页；[recovery.ts](../../packages/saas-server/src/modules/promotion/referral-payments/recovery.ts)在completeThrough落后于paidAt时还可重启扫描。页、买家、决定均有预算，因此完成是跨多次推进的流程，不能由一次调用次数推断。

调度器的[任务隔离](../../packages/saas-server/src/modules/scheduler/worker.ts)保留兄弟任务执行机会，设计上应保留。其返回值是排队的scheduled job数量；当前不返回各买家的历史/返利/资产完成回执。某买家异常也可能先被recovery计入failed，再由scheduler正常结束。本地原生scheduled端点返回ok不能代替财务结果断言。

## 消费链与权限链

```text
新业务请求：live身份/成员/业务操作权限 → canonical target
→ 有效feature / capacity / meter及当前quota/credit → 持久执行记录
→ reserve原身份 → 持久链接operationId → dispatch / markStarted
→ 持久可信结果 → collector取实际usage → commit原operation

结果未知：markUnknown → 保留预留 → 从原执行证据核对 → commit
确证未开始/无计费用量：release原operation；超时本身不提供这种证明
```

新准入与旧操作结算的授权不同。新操作校验当前身份、目标与有效权益；旧操作由可信executor证明持久执行所有权，沿原target、correlationId、meter与配额窗口结算，不能因成员变化或积分到期抹去已发生的用量。公开API/MCP不接受任意实际usage或settlement。容量并发由真实资源写入的admission adapter原子执行；单独读取count或entitlements.check不能保证最后一个名额。

## 时间与推进责任

| 时间或边界 | 事实与规则所有者 | 守卫与恢复义务 |
| --- | --- | --- |
| 活动 / 码准入窗口 | Core / Codes | `[start,end)`控制新准入，不能取消已受理承诺 |
| 首次验证与付款截止 | Onboarding固定Enrollment | 保留原锚点与版本，campaign暂停/改版不重算 |
| 返利成熟availableAt | ReferralPayments原award | 从原paidAt推导；未成熟不得到账，晚处理不延后原成熟 |
| 历史扫描cutoff | Commerce History | 证明范围与completeThrough；新付款可使旧complete不足 |
| recoverAt / nextAttemptAt | 各原生store与履约服务 | 是允许再尝试的下界；错误延期未必改变业务receipt版本 |
| cron唤醒 | Scheduler / 平台 | 当前配置每5分钟；不是每份receipt到期即准点执行的承诺 |
| 周期礼包 / quota刷新 | Rewards planner / Billing quota | 分别按原anchor和原窗口；日/月/DST不借用活动结束时间 |
| 每批资产expiry | Billing包效果、Grant与Bucket | 到期立即拒绝新消费；cron未清扫不能继续可用；迟发不改原expiry |
| 已预留操作结算 | Ledger与业务执行记录 | 固定原批次与quota period；新窗口不能替旧操作结算 |
| Stripe截止 / 幂等保留边界 | Resources / Checkout provider适配 | provider秒与领域毫秒明确换算；未知创建不换key重建 |

资产有效与可消费分别使用[grantStatus](../../packages/saas-server/src/modules/billing/entitlements/selector.ts)和[isSpendable](../../packages/saas-server/src/modules/billing/ledger/allocation.ts)；测试消费、查询、后台投影时必须消费这些规则的真实结果。不能在fixture中另造一个“积分过期时间”覆盖上述多个时钟。

## 结构性发现与处置方向

领域输入：[Core审查](../../.controller/promotion/verification/promotion.md#design-only-core-review--request-51960-2026-11-02)、[Commerce审查](../../.controller/promotion/verification/payments/commerce-design-review.md)、[Rewards审查](../../.controller/promotion/verification/entitlements.md)、[权限审查](../../.controller/promotion/verification/permissions.md)、[Scheduler与历史审查Task](../../.controller/promotion/verification/payments/p1-recovery-cadence.md)。这些是源码与已有证据的分析，不是新运行结果。权限主控另审查了当前root身份链：其API Key认证已变为每次D1准入，该变化不自动属于旧候选；OAuth/cookie各有自己的缓存/撤权边界，不能继承Key的时效保证。下面按能改变完整业务结果的问题排序，不以文件大小或单个失败的修复成本排序。

| 问题与证据级别 | 触发、后果与责任 | 选定方向或仍需明确的政策 |
| --- | --- | --- |
| 推进/完成契约已补；旧失败保留，provider接受按固定版本记录 | 原先History通常一页、Referral返回计数、Scheduler丢弃域结果，消费者只能猜测是否选中、失败或待下次；四次dispatch不是四次该买家的有效推进 | 已合入[原生进度读取与共享选择](../../packages/saas-server/src/modules/promotion/referral-payments/recovery-read.ts)、本次有界结果及先观察再触发的消费者。首次无原奖review允许无pin，原奖须精确pin；不承诺120秒内完成。实际D1及最终P1/P3接受见验证总览，不据此推断墙钟scheduler及时性 |
| Reward租约与完成权脱节；已修，真实D1与main完整检查通过 | [fulfill](../../packages/saas-server/src/modules/promotion/rewards/service.ts)原完成/错误写仅匹配processing；租约过期接管后，旧worker可覆盖新worker。原生SQLite新7例中旧3失败/4通过；未发现重复入账 | 已合入attemptCount完成/错误CAS；owner53/53后，main真实D1 Rewards12/12（含迟到blocked不覆盖接管者）通过。原资产身份/窗口/五分量均验证；[unit](../../packages/saas-server/src/modules/promotion/rewards/service-attempts.test.ts)与[D1](../../tests/integration/promotion-rewards.test.ts)分层保留 |
| 购买与优惠收据关联缺少完整后置条件；当前已同批闭合 | [startCheckout](../../packages/saas-server/src/modules/billing/commerce/service.ts)早期第二关联失败后，已有Session分支直接返回；旧故障用例复现未补链，后续方案已演进 | 当前[links.ts](../../packages/saas-server/src/modules/billing/commerce/links.ts)以同D1 batch及必需写入guard关联原purchase/admission，重放保留同Session/provider key；staff恢复另将命令/audit同批保存。C2旧分两写描述仅属历史；实际D1与C3 Sandbox接受见验证总览 |
| 金融决定与来源闸门原跨提交；已修，真实D1通过 | 原返利service先保存退款/review，再hold/reverse；owner SQLite已复现接受后旧worker仍fund。现[saveReceipt](../../packages/saas-server/src/modules/promotion/repository/referral-payments/client.ts)同batch串接接受CAS、原Billing closure与Reward marker | 下节有限方案B已合入，main真实D1六文件55/55通过，包括同version竞争、原recipe冲突回滚与E先于F阻断入账。已发资产仍按原来源冲正，不能称余额原子冻结；完整检查与真实Stripe接受分别记录 |
| Enrollment与奖励承诺混淆；确认的当前政策 | [Onboarding](../../packages/saas-server/src/modules/promotion/onboarding/service.ts)冻结资格但未占预算；首Claim仍可因名额/预算永久拒绝 | 本轮明确Enrollment是固定资格，只有成功Claim才是预留全计划的承诺。查询应表达拒绝原因，不能用pending=false表示已发奖；保留原子预算守卫 |
| 改版上限与共享人口不具同一版本；确认的当前政策 | [Claims](../../packages/saas-server/src/modules/promotion/claims/service.ts)对旧Enrollment用旧revision limits，Checkout用当前revision，但[usage](../../packages/saas-server/src/modules/promotion/queries/usage.ts)跨revision累计。旧上限100改10、已用10时，旧参与仍可能准入而新参与拒绝 | 不把新revision的10宣传成全活动统一硬上限；不以latest覆盖原条款。若需单一活动硬上限，应由Core固定活动容量或另设明确的全局准入政策，并处置已接受承诺；不是改一条测试预期 |
| 优惠准入占用与成交次数混淆；确认的当前政策 | [admit](../../packages/saas-server/src/modules/promotion/discounts/checkout/service.ts)在provider前占共享次数，当前无release；未知、放弃或创建失败都可能继续占用 | 当前计数命名为优惠准入/保留名额，不能称已成交数量。不得TTL释放未知结果；可复用名额需Commerce证明原对象不可再成功，并与Core定义持久释放状态 |
| 后台批次生成缺少原命令重放；D4已选并实现 | 旧[发码输入](../../packages/saas-server/src/modules/promotion/codes/contracts.ts)没有issuance requestKey，提交后丢回包会另发整批；兑换幂等不能证明发码幂等 | 当前使用staff账号+稳定requestKey恢复原批次，变参拒绝、重放不增发；[D4边界](#d4选定边界发码命令与原批次恢复)及验证总览保留实际接受。该历史缺口不再作为新修复任务 |
| 未知Checkout缺运营终点；C3已提供原关联恢复，金融补录仍有边界 | 未关联创建超过安全horizon仍不得再create；远端paid GET不能独立证明原paidAt、原签名事件及coverage事实 | 当前staff后台可核对原scope/Customer/Session并恢复唯一原关联，同原命令重放；不换key、不新建对象、不从GET补造付款。仅linked仍需独立核对原事件与履约，详见[C3边界](#c3选定边界原购买关联的运营恢复) |
| hold不等于可逆冻结；确认的当前能力边界 | [holdFromSource](../../packages/saas-server/src/modules/billing/fulfillment/service.ts)永久停止未发效果，保留已发资产；没有unhold。部分refund/review后普通retry不保证发剩余量 | 当前运营说明必须写“停止继续发放/需核对”，不能写“重试即解除冻结”。不得删除receipt或重锚expiry；可逆冻结或补偿另需授权裁定、原证据与数量契约 |
| 冲正汇总的量纲不完整；展示/契约风险，未发现错误扣款 | [reversal契约](../../packages/saas-server/src/modules/billing/fulfillment/reversal-contracts.ts)每effect有definition/unit，顶层把不同钱包数量相加 | effect维度为金额权威，顶层用于缺口判断；展示须按definition/unit分组，不能当单钱包余额或现金 |

另有两个应保留的明确边界：未发布草稿目前不能end，不能通过发布不完整活动来伪造清理；后台持久事实集合是只读，但[客户精确资产读取](../../packages/saas-server/src/modules/billing/queries/README.md)与[Entitlements.getSummary](../../packages/saas-server/src/modules/billing/entitlements/service.ts)会先恢复购买与due grants。这是已声明的按需恢复，测试应在调用前保留原始持久状态，再验证读取是否推进；否则读取本身修复状态，会掩盖scheduler链缺口。

权限审查未发现这些正常入口需要新增通用权限层的依据，但保留两个支持限制：trusted usage的actor/correlation字段只是合法形状，具体业务服务仍须证明持久执行与恢复所有权；live撤权约束后续授权，未声明原子取消全部在途效果。新Reward funding另有同批recipient守卫，这个较强保证不能外推为全系统取消保证。

## D4选定边界：发码命令与原批次恢复

已选定按本安装、发码操作、当前可信staff账号和稳定requestKey识别一次发码；campaign/rule、数量、限额、窗口与规范化label为命令参数。同身份同参找回原batch/code身份和值以及当前disable标记，变参拒绝；原提交后丢响应不产生新一批。兑换仍有独立requestKey与各层上限，发码重放不消耗或重置这些上限。

现有批次缺命令身份，选两个nullable字段`issuanceActorUserId`、`issuanceRequestKey`及组合uniqueIndex，不增加重复参数JSON或通用command表。原参数可从immutable batch及最多100份完整一致的Code重建；不完整/异质数据拒绝恢复，不能补造缺码。legacy null行保持原ID与查询，不能从label猜历史命令。唯一批次插入和全部Code必须同一D1 batch，竞争失败重读已提交赢家，不吞批次冲突后继续插子码。

所有入口先做live staff/audience/scope授权。写重放仍需admin:write；读恢复沿现有admin:read列表并由facade注入当前actor，requestKey只作精确筛选，不能充作权限。浏览器在首次dispatch前保存原key及规范化payload，刷新/未知结果恢复原命令；不保存明文码或credential。现有输出结构与operationId不新增另一套流程，机器客户端与UI汇合到同一Codes契约。

发码UI的已知拒绝不能永久锁住管理员，也不能用失败或空查询证明原key已取消。已选最小纠错方式：仅收到精确匹配的native前置拒绝后，管理员可显式更正参数并继续使用**同一requestKey**；保留原提交和待更正参数，不能静默覆盖或换新key。此前在途原参数仍可能先提交，唯一actor/key保证只有一批；若发生request_conflict，恢复并展示真正原批次与参数差异，不能称新参数已生效。not_ready或未知不据此清空、重置或换身份。没有引入永久拒绝/取消凭证；已提交参数仍不可变。该路径的持久保存失败、刷新、双tab、旧回复与原/更正竞争需独立测试。

此节契约已形成Core原生/schema、同key竞争补充和Surfaces最终23路径源码，main已审查并随101路径精确吸入固定私有候选；真实D1/UI仍未接受。`createBatch({actorUserId,command})`与exact-key list由Core提供，后台/facade/API供给归Surfaces；三处既有调用者及玩法文档迁移一并接入。root已在最终Admin Application SOURCE READY58699及单次类型反馈后精确吸入，4个D4测试使用真实应用入口。2026-11-02重新核验发现旧Promotion迁移已经提交于191f142，SQL/snapshot均等于HEAD；不能沿用旧记录将其删掉重生成。主控保留该已提交迁移和他域API Key迁移，仅为D4生成一条新增nullable actor/key与独立index的迁移；root/候选各按原生snapshot lineage生成并完整检查SQL/snapshot，任何rebuild tripwire停止，不apply共享库。具体语义、状态/权限与跨UI/API/SDK义务见[Core D4设计](../../.controller/promotion/verification/promotion.md#d4-issuance-command-recovery--design-only-53521)。

## C3选定边界：原购买关联的运营恢复

已选择原生本地读取、显式provider核对、唯一原Session关联恢复的有限方案；原生及购买详情源码已完成SOURCE审查并精确合入root/固定候选，运行验收仍待。原生声明位于Commerce recovery/contracts.ts与service.ts，设计依据见[Commerce设计](../../.controller/promotion/verification/payments/commerce-design-review.md#c3-finite-native-checkout-operations-recommendation-parent54151)。后台消费沿既有购买详情，不另建独立支付恢复工作台。

| 原生操作 | 输入与职责 | 结果边界 |
| --- | --- | --- |
| `getCheckoutRecovery({input:{purchaseId,target}})` | 只读原购买、admission与原付款事实 | 本地关联状态与付款处理进度；不访问Stripe |
| `inspectCheckoutRecovery({input:{purchaseId,target,sessionId?}})` | 显式只读Stripe核对原账号/模式、不可变购买与完整商品/折扣关系 | 查询覆盖、候选、原Session证明或未知原因；不写关联 |
| `recoverCheckoutLink({input:{purchaseId,target,sessionId,requestKey,reason},actorId})` | 实时授权适配器注入actor；原命令重放，或fresh provider proof后原子补关联 | 原purchase/admission链接、成功命令回执和窄audit同批提交；不代表付款到账 |

```mermaid
sequenceDiagram
  actor Staff as 管理员
  participant UI as 既有购买详情
  participant Auth as 后台授权适配器
  participant Commerce as Commerce Recovery
  participant Stripe as 原账号Stripe只读接口
  participant D1 as D1
  Staff->>UI: 查看原购买
  UI->>Auth: purchaseId / 精确target
  Auth->>Auth: live staff + 目标授权
  Auth->>Commerce: getCheckoutRecovery
  Commerce->>D1: 原purchase / admission / 付款事实
  D1-->>UI: 关联状态与独立付款进度
  Staff->>UI: 显式核对原Session
  UI->>Auth: inspect原购买及可选Session hint
  Auth->>Commerce: inspectCheckoutRecovery
  Commerce->>Stripe: 已存ID GET或原anchor有界全状态查询
  Stripe-->>Commerce: 候选及完整性证据
  Commerce-->>UI: verified / incomplete / ambiguous / conflict等
  Staff->>UI: 保存原body/key，确认原因并恢复
  UI->>Auth: 原purchase / Session / key / reason
  Auth->>Commerce: recoverCheckoutLink + trusted actor
  Commerce->>D1: 读取同actor/key原命令回执
  alt 已成功且同参数
    D1-->>UI: 原结果，离线重放
  else 无成功回执
    Commerce->>Stripe: fresh完整原身份核对
    Commerce->>D1: 一个guarded batch：原purchase+admission+命令回执+audit
    D1-->>UI: 全部提交，或整体回滚/冲突
  end
```

本地关联的unlinked/purchase_only/admission_only/linked/conflict，与no_facts/pending/recorded付款处理进度是独立维度。open、expired或complete的Session可以在原身份确证后补关联；Session状态本身不构成付款事实。23小时边界仅限制原create重试，不决定Session寿命、关联资格或优惠名额释放。已有非空customer/subscription/item不被未来null覆盖。

无原anchor不做账户扫描；有界查询缺页、重复、歧义、hint冲突或provider scope变化保持明确未确认。完整零结果仅表示声明人口内未匹配，不能证明全局不存在。关联恢复不创建或过期Session，不释放优惠次数，不重算今日Catalog，不伪造paidAt或支付事件。

native实现与测试由[有限Task](../../.controller/promotion/verification/payments/checkout-recovery.md)持有；三操作签名已稳定，main初步审查后已向Surfaces释放[购买详情有限消费任务](../../.controller/promotion/verification/payments/checkout-recovery-surfaces.md)，只准备私有源码及小unit，避免复制provider判据。冻结19路径native包已完成main最终源码审查，连同购买详情、Sandbox setup与执行器随101路径精确吸入root/候选；真实D1与后台流程接受仍待，上图不是已通过UI证据。原受信支付事件恢复及legacy direct subscription仍明确留待后续，当前不承诺这些能力已闭合。

恢复验证按故障发生的位置分层。浏览器丢app回包只能证明客户端未知，不能证明Stripe成功后原生关联尚未提交。原生/D1受控provider从实际`startCheckout`进入未知，验证并发、原子双链与重放；普通浏览器seed只证明声明的界面状态。完整真实浏览器由[隔离Sandbox setup](../../.controller/promotion/verification/payments/checkout-recovery-sandbox.md)让实际Stripe原Session创建成功后丢结果，随后使用未改的后台action与默认provider GET完成核对/关联；生产Worker不增加调试入口。设置必须保留原customer锚、准入快照、购买/key与真实Session回执，不能事后清空成功links。直接注入`CommerceRuntime.provider`会抑制原生customer准备，因此测试组合保留默认composition，只暂时装饰原SDK的精确create，finally恢复原方法；不复制准入规则。该setup已修正“观察后最终读取失败丢descriptor”和“无关SDK调用被原购买读取阻塞”，当前仅SOURCE及fake传输回归接受，真实Sandbox尚未运行。

[执行组合](../../.controller/promotion/verification/payments/checkout-recovery-execution.md)将身份准备与不可变测试授权分为两阶段，避免构建时绑定的真实ID被第二次globalSetup重置。两次构建使用同一份隔离D1，第二阶段不再reset。原生清理/重读依赖生产alias与extensionless导入，复用第二阶段无globalSetup的专用Vitest入口，走不打开浏览器的独立分支，保留真实原生ownership核验；不为Node直接导入另造loader或改原生模块。执行器和接入源码已完成审查、重建并精确吸入root/候选；默认unit已实际加载六suite并通过，停止或停止回执失败时禁止dispose的lifecycle13/13包含其中，真实进程行为仍待验。Node帮助入口通过不证明此Vitest路径已加载或真实流程已执行，下图不是实际执行证据。

```mermaid
flowchart LR
  Bootstrap[正常globalSetup一次：迁移、构建与preview] --> Identity[账户fixture与真实登录：记录staff、buyer、workspace]
  Identity --> Stop[停止并核验自有bootstrap进程]
  Stop --> Bind[绑定不可变authority与测试wrapper]
  Bind --> Preview[第二次构建与preview：保留同D1、不reset]
  Preview --> Prepare[默认native checkout：保留原Session后丢结果]
  Prepare --> Save[即时保存ready或unknown与原descriptor]
  Save --> Ready{ready且双链为空？}
  Ready -->|是| Staff[独立staff登录：核对、恢复、丢app回包、原key重放]
  Ready -->|否| Cleanup[仅原Session核验与清理：preview保持运行]
  Staff --> Cleanup
  Cleanup --> Retain[分别保留主错误、清理错误、原D1与回执]
  Retain --> StopOwned[停止并核验自有进程]
  StopOwned --> Stopped{停止与回执均确认？}
  Stopped -->|是| End[移除精确临时输出，保留D1与证据]
  Stopped -->|否| Keep[保留输出和失败，由原owner核对]
```

观察到Session的prepare在后置读取/核验失败时返回保留原descriptor的`unknown`，不能宣称ready。后续读取仍失败时保持拒绝；执行方必须立即持久保留首份sanitized结果，丢响应只读同authority/run/key，不再创建。capture未持久化但已观察ID时，使用同authority的独立精确清理；未观察到Session不等于provider不存在，禁止扫描或换key补建。setup与恢复均不付款、不生成资金事实或发放资产。

## R2选定边界：接受决定与原来源停发

已选择同D1提交的有限方案B；十路径已精确合入，真实D1六文件55/55通过；最新lint/typecheck通过，全量unit仍有独立env-example超时，真实Stripe返利接受另计。定义E为新的返利决定成功通过identity/version/provider pin条件写并提交，F为一个原effect的新funding batch提交。对E时已由Core持久承诺的原Claim/Reward，review或按现有政策计算的正撤回量须在E的同一batch持久原Billing owner与hold/revoke，以及必要Reward恢复marker；E之后F不得新增该来源资产。原奖从payment row→原Claim request→occurrence0 Reward正关联发现，receipt.rewardId为空不能跳过。实际funding继续在同批检查永久closure，单独worker预查不能替代。

边界保留：F先提交的资产继续按原来源累计冲正，已预留/消费/过期造成的不足明确review，不能说已有余额被原子冻结；各effect独立提交，不承诺整包all-or-none。E时无Claim，旧版本准入须失败；初始review后来证据充分时仍可首次准入，已有source永久hold不解除。原政策算出revokeQuantity=0时不凭raw refund状态另造停发规则；无净量重发、预算释放、source换ID或expiry重锚。

本轮保证限定于已有Core承诺和从持久Reward加载原条款的受信调用链，沿用[Billing原生契约](../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts)；没有选择另建低层全局Reward登记策略。实现必须用正关联核对原奖与目标，缺失/冲突不得当普通来源放行。Commerce拥有接受CAS与停发原因，Rewards/Billing拥有原来源closure语义及永久key/owner规则；组合原生statement，不复制保留key或退款selector。

CAS与closure必须对应同一个实际接受决定，不能仅凭version=N+1推断本次胜出；条件写输家不能按自己的不同决定关来源，owner/target/recipe冲突须整批回滚。首次准入、已存但未链接、review→充分证据、partial/full与晚到worker分别按下表接受。完整设计依据：[Commerce](../../.controller/promotion/verification/payments.md#r2-financial-acceptance-and-source-issuance-gate--design-only-parent53095)、[Rewards](../../.controller/promotion/verification/entitlements.md#53098-r2接受决定与来源闸门design-only联合输入)。vemibo为有限跨域实现owner，nonovi提供金融语义咨询；只在私有候选相对包修改与小范围SQLite测试，真实D1及全局接受由zulupe执行。

接受与发放的实际边界如下；E是整个接受batch提交，F是某个effect的funding batch提交，不是worker开始或一次HTTP返回。

```mermaid
sequenceDiagram
  participant C as Commerce决定
  participant D as D1
  participant W as Reward旧worker
  participant B as Billing
  W->>B: 读取原Reward并完成preflight
  C->>D: 原receipt identity/version CAS
  Note over C,D: 同一batch：CAS胜者→原owner→永久hold/revoke→恢复marker
  D-->>C: E提交；任一原target/recipe冲突整批回滚
  W->>B: 尝试原effect funding
  B->>D: 同funding batch检查原source closure
  D-->>B: E先于F，拒绝新增原来源资产
  Note over W,B: 若F先于E，保留原资产，后续按原来源累计冲正
```

| 原生状态/交错 | 必须保持的结果 | 当前证据 |
| --- | --- | --- |
| 同version两个不同决定 | 只有实际CAS胜者的决定与closure生效 | [新D1](../../tests/integration/promotion-referral-acceptance.test.ts)第1例 |
| 原Claim/Reward已承诺但receipt.rewardId为空 | 正关联原request/occurrence0；不能跳过停发 | 新D1两例及[22个SQLite例](../../packages/saas-server/src/modules/promotion/referral-payments/acceptance.test.ts) |
| E在preflight后、F前提交 | 原source/grant/bucket/ledger均无新资产；late完成不能覆盖marker | 新D1第2例 |
| 原target/recipe/owner冲突 | receipt、closure与marker整批回滚 | 新D1第1例；SQLite额外冲突矩阵 |
| F先于E；原余额已预留/消费 | 原来源累计冲正与缺口review，兄弟来源不受影响 | SQLite及原联合/Billing D1；真实Stripe退款仍待 |
| 初始review无Claim；后续证据充分 | 旧version不能准入；允许首次原准入，已有永久hold不解除 | SQLite；不冒充此分支独立真实provider证据 |

## 从契约生成下一阶段验证

沿用[PB场景索引](./verification/scenarios.md)和各域原生状态矩阵。每个模块分别覆盖合法/拒绝迁移、守卫边界、终态、重放；跨域测试再覆盖有意义的事件交错。安全性与推进性分开：不重复发奖并不能证明最终会发；推进到review也不能证明资金已结清。自动恢复的推进性以持续唤醒、provider最终给出充分证据、受益人可用且无永久hold为前提，不能把这些假设隐藏在mock中。

| 决定性流程 | 必须联合验证的状态与结果 | 合适证据 |
| --- | --- | --- |
| history分页、due与晚到 | 未到期无推进；到期继续原页；新付款使旧complete不足；预算未选中与失败可区分；120秒后首次充分证据可直接eligible | 原生store/服务状态测试、真实D1、受信进度读、保留原等待前提的真实Stripe场景；不复制SQL或60秒常量 |
| A租约过期、B接管、A晚到 | A的成功/失败不覆盖B；hold/cancel优先；一个原source、grant、bucket与账本，最终状态与资产一致 | 可控异步端口触发真实条件SQL交错，再以必要D1验证边界；不是单测函数返回值 |
| provider成功、本地第二关联失败 | 原purchase和admission最终链接同一Session；同key变参拒绝；不重新占名额或创建provider对象 | 原生Commerce真实D1故障点与重放，关联资产/订单查询；provider受控与真实Stripe分层记录 |
| 丢回包、重复兑换/发码、cap改版 | 生成与兑换分别有命令身份；相同命令原回执，变参拒绝；旧/新revision按明确容量政策断言，共享人口不会被各玩法重复计算 | Core状态矩阵、D1并发、Admin SDK与后台实际操作；不能用成功兑换替代生成恢复 |
| 退款 × 发奖 × 消费 × expiry | 已接受事实、source闸门、尚未发放与已经可花分别断言；到期不新花、原预留可结算；累计撤回不回退、不扣兄弟来源、缺口明确 | Payments/Rewards/Billing联合D1交错；原source五分量账本；真实Stripe原付款部分/全额退款 |
| 角色变化 × 旧执行 | 新请求按live角色/目标拒绝；旧操作由可信owner按原target/meter/quota窗口结算；客户不能调用内部恢复或读他人订单 | 权限矩阵、生成Client→注册API/D1、多身份浏览器；业务用量必须有真实adapter |
| 联合运营全过程 | 包/价格/促销准备→后台创建核对发布→客户购买/兑换→原事件→权益/返利→消费→退款→前后台读取一致；每步保留失败与未知分支 | 现有Vitest/D1/SDK/Playwright/Stripe体系按同PB编号串联，严格记录实际走到的阶段 |

实施次序：先补不改变政策的完成权与关联恢复，再补原生进度契约及其消费者；金融闸门、容量/释放、发码恢复与运营终点按上述跨域责任明确后推进。候选只接审查后的精确增量，按影响运行状态测试、D1和真实流程。P1返利/退款、P2续费、P3真实失败恢复已有固定版本的实际接受，P4旧版接受与最终候选未复跑分别记录；精确范围以[当前验收表](./verification/README.md)为准，设计审查不扩大运行结论。

## 系统性排查：原因与验证流程

使用[系统与契约排查指引](../development/systematic-troubleshooting.md)。以下区分已经观察到的流程问题与仍需领域判断的设计风险；不是新一轮全量测试计划。

| 已观察的问题 | 结构原因与依据 | 处理与停止条件 |
| --- | --- | --- |
| 迁移后多个入口用例同时失败 | 测试仍要求原Request对象、无ExecutionContext调用私有图、扫描手写Action、使用旧IntlProvider；与当前Worker安全归一化、gateway及AppIntlProvider契约不匹配 | 从真实入口重建最小fixture，保留业务断言；相关入口与促销presentation定向通过即停止局部复跑，不据此更改领域规则 |
| 一个Action名称对应两个不同权限的操作 | public成员自助与private staff管理共用operationId；生成器原仅检查同group重名，不能保证统一Action追踪身份 | private使用adminRemoveTeamMember，生成器写入前检查跨surface/group重名；public ID保持原值，生成集合及唯一性检查作为边界 |
| 小范围测试也触发大量转换，执行成本不成比例 | 命名检查用raw glob导入整个src，检查目标与构建图混在一起 | 只导入生成Action源码，剩余源码用stdlib读取；同27例本次34.351s→9.212s，这是该次测量，不是性能上限或业务正确性证明 |
| 通过与失败难以归到同一版本 | 固定金融候选、持续迁移root和后续生成物同时存在；旧通过不覆盖新变更，重跑也不能补上缺失的版本关系 | 每次记录场景、源码/配置/生成/构建版本与实际推进阶段；按变更影响选择复验，同版本已通过项不重复执行 |
| SOURCE子任务完成后端到端仍未闭合 | 准备、采集、提交、恢复分别交付，局部脚本可用不代表后台→成交→权益全过程可用；一次失败可能经过多个交接 | 领域主控负责完整业务结果；跨域只保留事实/命令/恢复接口，主控整合终点；不再把单断言或单脚本作为新分派单位 |
| 正常读操作掩盖恢复链是否运行 | 部分Billing查询会按需恢复；“查询后已到账”不能证明scheduler推进 | 先保留原持久状态，明确本次读取能否产生效果；安全性与推进性分别判断，未知状态不写成完成 |

设计检查沿本页已有“事实所有权”“跨域完成”“时间与推进责任”三张模型展开，不另造平行状态枚举。领域负责人先核对当前源码是否已修历史缺陷，再提交真实未决问题；没有新缺陷应直接说明。各域分析归[现有任务](../../.controller/promotion/verification/controller.md#本轮系统性排查用户-2026-11-03-新指示)，主控负责回写跨域结论。

### 本轮领域复核的实际差异

下表区分源码修复与定向运行接受；本轮12文件195unit、4文件84D1及两条浏览器回归已通过。整体types的两个无关setup-ui错误和审计结果仍单独保留，不能称全仓检查通过。旧R1/R2、C2/C3、D4已修的部分不再重新列为缺陷。

| 结论 | 依据与最小处理 | 验证与停止条件 |
| --- | --- | --- |
| **源码已修：可发布条件与可信事实供给** | [客户Actor](../../packages/saas-server/src/modules/promotion/customer/actor.ts)在原有一次账户读取中取得createdAt，向Core供给毫秒registeredAt；冻结command的注册事实优先。Code/Check-in保持原不可变请求参数，避免补事实破坏旧receipt。通用productRefs仅Checkout有上下文，由[单一支持规则](../../packages/saas-server/src/modules/promotion/campaigns/policy.ts)约束发布schema及编辑器；旧快照不修改，旧不支持列表可显式移除 | 真实schema→builder→Core回归、编辑器及旧receipt兼容；Client/D1联合场景与原兑换UI补充真实入口证据。上述定向unit/Client/D1与PB-REDEEM-01浏览器均已通过；不外推所有玩法组合 |
| **源码已修：新人拒绝原因的安全投影** | [唯一客户投影](../../packages/saas-server/src/modules/promotion/customer/projections.ts)、[DTO](../../packages/saas-server/src/modules/promotion/customer/contracts.ts)与API共用七种安全原因，UI复用既有翻译，未知或内部码省略。已链接Claim优先accepted并隐藏残留拒绝；rejected表示最近未受理，不复制Core恢复分类 | 实际概览→API mapper/schema、各locale组件、原首次验证Client/D1/UI链已核对原因和Claim并通过；没有把受理混同到账，原准入/预算政策不变 |
| **保留边界：权益交付、停发与金融结清** | [Rewards复核](../../.controller/promotion/verification/entitlements.md#系统性排查-2026-11-03新绑定)确认原window、attempt完成CAS、同批closure仍在；永久hold不是unhold，blocked显式retry与冲正缺口review各有停点。恢复计数不证明全部追回 | 无新旁路证据则停止，不补新全局状态/补偿引擎。只有原source/完成权具体反例才选择相应最小存储验证 |
| **保留边界：关联恢复不补造付款事实** | [Commerce复核](../../.controller/promotion/verification/payments.md#本轮结论与历史修正核对nonovi82162)确认原key/scope、同批关联及coverage_pending；paid GET缺原签名事件/paidAt/coverage时仍应核对。后台只恢复link/command/audit，不能宣布资产已到账 | 先定位resource→link→monetary snapshot→coverage fact→receipt→Reward→资产的实际停点；没有新反例不重复P1/P3，不轮询或新建购买补造原事实 |
| **保留边界：权限与可信执行接入** | [权限复核](../../.controller/promotion/verification/permissions.md#系统性排查-2026-11-03新绑定)确认每invocation共享授权Promise、入口身份分离和live领域access；新产品仍须提供可信执行记录与collector，不能直接公开trusted usage | 无context跨调用复用、恢复免权或具体业务接入遗漏，则停止；不新增通用权限层。撤权阻止后续准入，不承诺取消全部在途效果 |
| **源码已修：已提交计费命令精确重放** | [usage.commit](../../packages/saas-server/src/modules/billing/access/usage.ts)先校验原执行身份，再查原Ledger receipt；仅从该receipt原command补缺省测量，沿用完整canonical比较并返回原success或refusal。没有receipt才collect/quote；不从当前终态重建成功，不增加表或第二份等价规则 | PB-BIL-14八例真实D1覆盖collector不可用/变化/移除、完整变参冲突、原拒绝重放及未提交hold；与既有Ledger/Usage授权一并定向验证。本轮真实D1已通过；不继承或重复旧付款链通过结果 |
| **暂不改：共享用量的长期查询成本** | Core共享人口语义正确；Checkout campaign位于snapshot JSON，现有索引未直接按campaign定位。尚无执行计划、rows_read或延迟证明预算不满足 | 仅在出现实际工作量问题时取只读EXPLAIN与代表数据；证实后再评估等价索引。不先加计数表、删除历史、TTL释放或把猜测当发布阻碍 |

事实供给矩阵对应本轮源码，运行接受单独记录：

| 玩法入口 | 注册时间的当前权威 | 商品事实的当前权威 |
| --- | --- | --- |
| 新人 / 邀请注册 | 注册及首次验证的固定registration | 没有购买商品；新revision拒绝通用productRefs |
| 邀请付款 | 原Enrollment关联的买家registration | 规范化付款按专用referralPayment.productRefs求值；新revision拒绝通用productRefs |
| 购买折扣 | Checkout可信用户createdAt | 服务器选择的精确product/price绑定 |
| 兑换 / 打卡 | 客户access从账户createdAt供给可信Actor.registeredAt，缺失或无效仍拒绝注册条件 | 没有购买商品；新revision拒绝通用productRefs；旧snapshot继续缺事实拒绝 |

三项修复已完成定向运行验证：[可发布条件必可求值](../../.controller/promotion/verification/repairs/condition-facts.md)覆盖可信事实、发布校验及后台编辑；[新人拒绝可解释](../../.controller/promotion/verification/repairs/onboarding-feedback.md)保留安全拒绝原因及翻译；[精确已提交命令可恢复](../../.controller/promotion/verification/repairs/committed-replay.md)区分原receipt恢复与重新测量。每项先反证原诊断和分派目标，再完成最小完整边界及必要验证。旧设计、任务和测试预期均可被推翻；修正时同步原生契约，并移除由错误假设引入的绕路。数据源、既有快照、原始身份及账本规则保持各自归属，不引入通用规则或重试平台。

```mermaid
flowchart LR
  Scenario[用户真实结果与不变量] --> Contract[职责与原生契约]
  Contract --> Flow[调用顺序与状态迁移]
  Flow --> Hypothesis[原因假设及替代解释]
  Hypothesis --> Cheap[源码 类型 生成差异或有限模型]
  Cheap --> Reconsider{目标或设计是否被推翻}
  Reconsider -->|是| Revise[修正任务 契约与职责 清理绕路]
  Revise --> Scenario
  Reconsider -->|否| Decision{是否仍有运行事实缺口}
  Decision -->|有| Runtime[只验证对应的存储 Client 浏览器或Stripe边界]
  Decision -->|无| Conclusion[记录判断与适用范围]
  Runtime --> Conclusion
```

有限模型只判断声明性质在选定状态、事件与调度假设下是否成立；D1原子性、真实付款和界面操作仍由各自证据证明。必要回归照常保留，问题长期未收敛时先改变诊断方式，避免重复执行相同链路。

进度契约细化时分开两类输出：本次原生有界推进的实际结果，与从持久事实读取的当前准备状态/历史覆盖/下次可推进动作。scheduled HTTP文本不能传回每买家的执行结果；现有lastAttemptAt也不能证明完成或失败。只读投影没有结果证据时明确unknown，不用receipt版本伪造进度，不为凑齐状态而默认新增持久tracker。若运营确需跨进程保留逐次结果，再明确attempt身份、完成权与崩溃窗口的持久机制。
