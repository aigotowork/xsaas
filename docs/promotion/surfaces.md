---
schema: document
status: active
description: Promotion 运营后台、客户中心、API 的真实字段、六种玩法与恢复操作。
links: [README.md, ../../.controller/promotion/tasks/surfaces.md]
---

# Promotion 操作与接口

> [文档地图](../README.md) · [领域入口](README.md)

本页对应源码中的服务与页面，不代表已部署或已通过真实 Stripe、浏览器验收。后台入口 `/admin/promotions`，客户入口 `/dashboard/promotions`；菜单由总控接线。客户中心顶部「查看积分和权益」进入 `/dashboard/billing/history`，未开启 Stripe 也可按原权限查看本地资产与承诺历史。后台使用 AdminPage、AntD、ProComponents，客户中心使用现有 Shadcn 设计系统。两端都调用原生 Promotion 服务，不通过 UI 自行计算资格、余额或返利。

## 配置前准备

1. 在 Billing Catalog 准备不可变的奖励包及版本。赠送效果必须支持 `explicit_grant`，不能使用仅支持 `paid_coverage` 的购买包。已有参考包 `promotion-reference-credit-unit@1` 每数量单位发 1 积分，每笔 2 天到期；`promotion-reference-trial@1` 为限期功能试用。参考定义不是自动启用的商业活动，分叉项目可替换。
2. `FEATURE_PROMOTION_ADMISSIONS_ENABLED` 控制新参与，默认关闭；启用后仍需发布并激活具体活动。Stripe 收款开关与这个开关分开。关闭新参与不删除历史、已受理领取或原履约恢复。
3. 在后台「活动」中填写名称、UTC 起止时间、总领取次数、每用户次数、每用户每周期次数、预算单位，再添加类型化规则。结束时间是排他边界。表单时间和 API 输入为 UTC 毫秒；API 响应输出 ISO 时间。
4. 依次预览、保存草稿、发布版本、激活。未来开始的已激活活动仍不可提前领取；暂停阻止新参与，结束为不可恢复的终态。更新草稿携带当前 `expectedVersion`，冲突时重新读取后再编辑。发布后再编辑不会改写既有用户的冻结条款。

精确校验在 [campaign.ts](../../packages/saas-server/src/modules/promotion/schemas/campaign.ts)、[code.ts](../../packages/saas-server/src/modules/promotion/schemas/code.ts)、[后台输入](../../packages/saas-server/src/modules/promotion/schemas/promotion-admin.ts)。表单不接收任意 JS、SQL、付款事实或发积分指令。

## 六种玩法

以下规则片段放入 `terms.rules`。公共活动字段示例为 `limits: {campaignClaims: 10000, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1400000}`，起止时间按实际运营窗口填写。`budgetUnits` 是奖励预算，不是余额；周期礼包在准入时规划并占用整个有限承诺的成本。一个活动含多个可独立领取的规则时，需相应提高用户总次数，不能把示例的单次限制直接用于所有组合。

### 1. 无邀请码的新人礼包

目标：新账号首次验证后，每天 20 积分，共 7 次，每次独立 2 天到期。

```json
{
  "key": "welcome-daily",
  "kind": "onboarding",
  "conditions": {"verifiedOnly": true, "personalOnly": true},
  "reward": {
    "packageRef": {"id": "promotion-reference-credit-unit", "revision": 1},
    "quantity": 20, "budgetUnits": 20, "delaySeconds": 0, "validitySeconds": 172800
  },
  "schedule": {"interval": "day", "every": 1, "occurrences": 7, "endsAfterSeconds": 604800},
  "combinesWithReferral": true
}
```

后台发布并激活后，用新账号完成首次邮箱或可信身份验证，无需填写邀请码。客户中心「新人礼包」显示受理状态、计划/已完成/待发/阻塞数量、下一次发放和原始结束点；「奖励」显示各笔实际资产到期与到账状态。重复登录、验证回调、刷新 session 不会重新入场。

日/周为固定时长，月/年沿原始锚点计算；最多次数由共享 `MAX_PROMOTION_OCCURRENCES` 限制，当前 120。没有无限周期。恢复不移动锚点，不把过期承诺延长为新的有效积分。要加 7 天功能试用，另配 `onboarding` 规则，包用 `promotion-reference-trial@1`、数量 1、`validitySeconds:604800`，不配置积分发放周期。积分有效期、功能试用窗口、活动招募期是三个独立时间。

默认礼包独立于邀请奖励。是否同享由 `combinesWithReferral` 明确配置；不因缺少邀请码而失去默认礼包。资格与原始条款由 [onboarding](../../packages/saas-server/src/modules/promotion/onboarding/contracts.ts) 保存，进度来自原生完整聚合，不从第一页奖励估算。

### 2. 日签到

后台添加 `kind:check_in`，设置如下规则；用户总次数例如 30，总预算至少覆盖预计领取人数与次数。

```json
{
  "key": "daily-check-in", "kind": "check_in",
  "conditions": {"verifiedOnly": true, "personalOnly": true},
  "reward": {
    "packageRef": {"id": "promotion-reference-credit-unit", "revision": 1},
    "quantity": 20, "budgetUnits": 20, "delaySeconds": 0, "validitySeconds": 172800
  },
  "checkIn": {"kind": "calendar_day", "timeZone": "Asia/Shanghai"},
  "combinesWithReferral": true
}
```

客户中心签到区直接领取，显示上次受理和下次可领时间。固定活动时区决定自然日，不随用户资料时区改变。若要距上次受理 24 小时，改为 `checkIn:{kind:"rolling",intervalSeconds:86400}`；这与自然日不同。同周期并发或重试恢复同一领取，奖励发放失败不重置领取次数。活动改版不能更换同一规则 key 的周期口径来重领。

### 3. 邀请码与有效邀请

后台添加 `kind:referral_registration`，奖励例如上述单位包 `quantity:100,budgetUnits:100`，无 `schedule` 或 `checkIn`。设 `combinesWithReferral:true` 以允许与明确兼容的默认礼包组合。

客户中心展示稳定邀请码和 `/r/[code]` 分享链接，可复制分享。新用户从链接进入并完成真实新注册及首次验证后，来源固定，邀请人个人空间获得自己规则允许的奖励。仅访问链接、未验证注册、已有账号登录不计为新的有效邀请。客户区分别展示注册与已验证数量；来源列表脱敏，不包含被邀请人的邮箱、账号 ID、订单或奖励。

邀请奖励与新人礼包分别查询。未到账时先查原始奖励是否待处理、阻塞或预算拒绝，再在后台「奖励」按原奖励重试；不要用任意赠分补偿或让用户反复注册。真实归因和三个认证入口的接线见 [Engagement 原生接口](../../packages/saas-server/src/modules/promotion/referrals/contracts.ts)。

### 4. 权益兑换码

先发布并激活 `kind:redeem_package` 规则，指定固定包及数量。在后台「兑换码」选择活动与规则，填写：

```json
{
  "requestKey": "autumn-issuance-0001",
  "campaignId": "实际活动ID", "ruleKey": "gift-code", "label": "秋季礼包",
  "count": 50, "batchMaximumClaims": 50, "maximumClaims": 1, "maximumUserClaims": 1,
  "startsAt": 1793491200000, "endsAt": 1796083200000
}
```

最多一次生成 100 个码；批次总上限与单码、单用户上限同时生效。生成和保存同一批次原子完成。发码命令身份是本安装/D1、固定create-code-batch操作、实时staff账号与必填requestKey。键长度1–128，保留大小写和首尾空白；同账号、同键、同规范化参数返回原批次及全部原明文码，包含当前停用标记。已提交批次的变参返回request_conflict，原收据不完整返回not_ready，不生成替代批次。原发码命令重放先于当前活动政策；活动后来改版或结束不改写原回执。不同staff账号同键是不同命令，不能换账号来恢复原命令。后台普通批次/码列表仍可供staff全局核对。

发码抽屉在首次显式提交前，将规范化原body和key存入并读回同标签页sessionStorage，按当前站点origin与staff账号绑定，最多16384字符，不保存明文码或凭据。关闭再开或刷新仅加载原请求，锁定原日期/条款，不自动POST。收到精确匹配的原生前置拒绝（not_found/not_eligible/invalid_input）后，可以显式更正参数，但仍使用同一key；保存不可变原body及最多一个最新更正提案，不无限累积历史。先前未知后重试获得精确拒绝也可沿同key纠错，因为唯一actor/key仍只允许一批。拒绝不取消key，旧在途提案仍可能先提交。

每次派发前保存并读回attemptId及dispatched阶段，同抽屉串行派发；保存失败不发请求，旧回复不能覆盖新提案/结果。跨标签页的独立副本由原生唯一actor/key约束，不能声称本地锁已取消其他调用。成功后原抽屉显示完整原批次、全部码及批次/单码各自的当前停用标记；批次停用不逐一设置code.disabledAt。更正与旧提案竞争时，实际批次可能仍是旧条款；界面并列显示原条款、更正提案、实际九项参数及不一致提示，不称更正已生效。核对原回执后，运营可显式选择“开始另一批次”；只有下一次有效提交才保存新key。页面状态不等于已完成真实D1验收。

响应未知时在同一抽屉用“查询原批次”按精确key读取，再按batchId取完整码；“重放原请求”明确POST原body/key。读不到不证明没有提交，不启用新发码。存储损坏或拒绝时阻止新发码，可输入保留的key查询或使用普通历史列表；不要清除未知描述符换键重建。没有原body时只有查询，不拼凑body重试。当前仅支持同标签页恢复，未提供跨设备原body恢复。

机器客户先持久保存上例完整body/key，再调用adminCreatePromotionCodeBatch；未知后原样重放。只读恢复用adminListPromotionCodeBatches的query.requestKey（不得带cursor；campaignId若提供则取交集），原账号下最多一批且nextCursor=null，再用adminListPromotionCodes({batchId,limit:100})取全码。新POST和重放均要求实时staff、account audience及admin:write；精确读要求admin:read。服务只接受认证principal，body/query不接受actor、issuance envelope或now。键不授予权限，撤权或凭据失效时停止恢复并保留原身份。关闭Promotion新参与不关闭后台准备、历史和原发码恢复。

客户在兑换区提交区分大小写的权益码。页面保留同一码和 `requestKey` 至受理结果确认；刷新或丢失响应继续原请求，不能换键绕过次数。原生服务在同一准入链检查码、批次、活动和用户限额，受理后由原奖励履约。邀请码、权益兑换码、Stripe 折扣码是不同用途，不能互换。

### 5. 黑五七折及 Stripe 一站式准备

后台「Stripe 资源」内完成本地准备、创建、读取、导入、同步、停用和未知恢复。表单自动加载已验证的当前 Stripe 账户和模式并只读展示，从实际商品绑定或已配置套餐选择商品，从同账户/模式中可用的 Coupon 选择父项，Coupon 列表可继续加载。常规路径不要求去 Stripe Dashboard 查账户、商品或父 Coupon ID。缺失映射有明确 warning，不能伪造选项；高级限制和已有对象导入仍可填写技术身份。

每个操作绑定真实运行时账户、`test/live` 模式、固定活动版本和请求键。账户与模式由实际 Stripe SDK 核验，context 读取不接受账户或模式覆盖；资源命令仍重新核验。

Coupon 条款示例：

```json
{
  "kind": "coupon", "discount": {"kind": "percent", "basisPoints": 3000},
  "duration": {"kind": "once"}, "productIds": ["真实Stripe商品ID"],
  "maxRedemptions": 500, "redeemBy": 1796083200000
}
```

`3000` 基点是减免 30%，即七折；固定减免改为 `discount:{kind:"amount",amountMinor:1000,currency:"usd"}`，金额用最小货币单位。`duration` 可为 `once`、`forever` 或 `{kind:"repeating",months:N}`，与用户进入活动的时间窗口分开。

需要输入折扣码时，先准备并创建 Coupon，再准备其 PromotionCode：

```json
{
  "kind": "promotion_code", "couponResourceId": "本地Coupon操作ID", "code": "BLACKFRIDAY",
  "customerId": null, "expiresAt": 1796083200000, "maxRedemptions": 100,
  "firstTimeTransaction": false, "minimumAmountMinor": null, "minimumAmountCurrency": null
}
```

新建折扣活动先保存尚未绑定资源的草稿，取得真实活动 ID，再在规则内准备计划发布版本的 Stripe 资源，绑定后发布并启用；草稿无需伪造资源 ID。资源创建失败保留原草稿和操作恢复。发布与启用要求完整、准确的资源绑定。

独立资源表单按名称选择实际活动与规则，活动内入口则固定对应活动、计划发布版本和规则；使用原生 `checkoutDiscountRevisionId({campaignId,revision,ruleKey})` 生成固定版本身份，不能手工拼接字符串。准备只保存本地条款；「创建」才执行 provider 写入。导入使用同一完整条款外加 `providerObjectId`，系统先读取并精确核验规则，不匹配则拒绝。资源必须 `ready`、期望启用且对应目标版本，活动 `checkout_discount` 规则通过 `checkoutDiscount:{resourceOperationId,sessionGraceSeconds:1800}` 绑定。自动优惠绑定 Coupon；输入码优惠绑定 PromotionCode，其底层 Coupon 也需核验。所有 provider 时间精确到秒，毫秒值需整秒。

用户选择商品时提交码或采用自动优惠。两条购买路径都走可信优惠采用，不能叠加另一个 Stripe 自由输入框。Billing 历史页「订单金额」展开对应购买后，分别查看冻结的预计原价/优惠/税前总额，以及逐笔真实付款的原价、优惠、税、总额、抵扣、现金收款和退款。历史字段不完整显示未记录，已核实的零显示零；续费逐笔展示，不相加成原订单总额。付款核对状态、争议与完整性独立标明。

原生Catalog的一次性商品表单可选填折扣码，空白交由原生自动选择。提交前在当前标签页sessionStorage保存并读回完整原目标、商品版本、数量、折扣和requestKey；失败、pending/无URL、付款跳转及刷新都保留原请求，不把旧key配新码。禁新checkout或商品改版/下架时，已保存原版本仍有恢复入口，能否恢复由原生receipt决定。浏览器存储拒绝或损坏时停止新提交并解释；保存状态不等于服务已受理或已付款。此恢复仅在原标签页存储范围内，未提供跨设备恢复或已确认完成后的显式新购重置流程，不自动猜测完成后清除原key。

资源状态：`prepared` 尚未写入；`writing` 正在处理；`ready` 已核验；`unknown` 结果未知；`needs_attention` 需核对；`disabled` 停用。遇到超时先按原 `operationId` 读取，再同步或恢复。恢复必须保留原请求键，扫描不完整不能当作不存在。不能换键重建以绕过未知结果。停用先阻止本地新采用，远端未完成则继续原操作恢复。已付款和已承诺权益不因停用被删除。

### 6. 前三笔合格付款返积分

后台规则选择 `referral_payment`，填写前 N 笔、入场后的付款窗口、等待期、适用固定商品版本、与现金折扣是否同享，再选择固定包或整数换算。示例 `referralPayment`：

```json
{
  "firstPayments": 3, "paymentWindowSeconds": 7776000, "waitingSeconds": 604800,
  "combinesWithDiscount": false,
  "productRefs": [{"id": "eligible-product", "revision": 1}],
  "reward": {
    "kind": "amount_ratio", "packageRef": {"id": "promotion-reference-credit-unit", "revision": 1},
    "currency": "usd", "quantityNumerator": 1, "minorDenominator": 10,
    "maximumQuantity": 1000, "budgetUnitsPerQuantity": 1, "validitySeconds": 172800
  }
}
```

这是每 10 个美元分换 1 单位积分，上限每笔 1000，不是直接把百分比乘钱包。商品版本和币种替换为实际配置；默认不对团队各成员重复归因。固定包用 `reward:{kind:"fixed_package",terms:{packageRef,quantity,budgetUnits,delaySeconds,validitySeconds}}`。规则的资金权威来自 Commerce 完整付款历史，按可信完成时间和稳定付款身份判断前三笔，不按 webhook 到达顺序。

用户只看到自己的待确认/到账/部分冲正/已冲正/过期明细。等待期内不应显示为已到账；重复 webhook 不新增奖励；年付后按月履约不增加付款次数。退款累计重算留存奖励并关联原资产冲正，无法证明金额、分摊或排序时进入核对。禁止让公共 API 提交付款金额或强行解锁。

## API 与权限

原生服务边界：[客户 facade](../../packages/saas-server/src/modules/promotion/customer/service.ts)、[后台 facade](../../packages/saas-server/src/modules/administration/promotion/service.ts)。客户身份及个人空间来自实时认证与所有权，输入不能指定 `actor/userId/target/now/sourceId`。机器入口不读 App Router cookies、headers 或 locale request scope；复用 bearer principal。

| Surface | 操作与权限 |
| --- | --- |
| `GET /api/v1/promotions` | 自己的完整概览，`promotion:read`，account audience |
| `GET /api/v1/promotions/rewards`、`/referrals` | 自己的分页历史/脱敏来源，`promotion:read` |
| `GET /api/v1/promotions/check-ins/{campaignId}/{ruleKey}` | 自己的资格与下次时间，`promotion:read` |
| `POST /api/v1/promotions/check-ins`、`/redemptions` | 显式签到/兑换，`promotion:write` |
| `/api/admin/v1/promotions/campaigns` | 独立 staff 草稿、预览、发布、状态操作，`admin:read/write` |
| `/api/admin/v1/promotions/code-batches`、`/codes` | 独立 staff 批次/明文码管理，`admin:read/write` |
| `/api/admin/v1/promotions/resources` | 独立 staff Stripe 全生命周期，`admin:read/write` |
| `GET /api/admin/v1/promotions/resources/context` | staff 当前已验证scope、商品和分页父Coupon选项，`admin:read`，不接受scope覆盖 |
| `/api/admin/v1/promotions/rewards` | staff 查询与原奖励重试，`admin:read/write` |

定义在 [公共 contract](../../packages/saas-server/src/contracts/public/promotion.ts)、[独立 admin contract](../../packages/saas-server/src/contracts/admin/promotion.ts)，由现有 Zod4/oRPC 链生成 OpenAPI、MCP、SDK/CLI；总控负责 root registry、scopes 和统一生成。分页 `limit` 1–100，`nextCursor` 与原筛选条件一起回传，换筛选需清空 cursor。概览的 reward/referral/checkIn 各有独立 cursor。

业务拒绝保留 `{ok:false,error:{code,retryAt?}}`，HTTP 成功不等于领取或远端创建成功。典型处理：`revision_conflict` 重新读取；`already_claimed/limit_reached/budget_exhausted` 不生成新奖励；`not_started` 等候原时间；`disabled` 停止新参与；`recovery_incomplete` 保留原操作继续核对。认证、权限和输入错误继续使用现有 problem+json。不存在公开的任意赠分、付款事实提交、履约重试或奖励冲正接口。

## 恢复与验收边界

后台「奖励」按用户/活动筛选原记录并重试原 `rewardId`，目标、包版本、原始到期和 Billing source 不变。客户 `displayState` 区分 `pending/credited/partially_reversed/reversed/expired/blocked/canceled`，不能把 `status:succeeded` 当作资产永不过期；实际到期看 `assetExpiresAt`，`expiresAt` 是原奖励窗口。

源码已包含真实页面/actions、共享授权 facade、31 个 public/admin 操作和类型化响应投影。本域 API/文档 4 文件 13 项定向 unit 通过：权限先于验证、team credential 拒绝、受益人/时钟注入拒绝、请求键保持、客户隐私、未知 Stripe 操作投影、分离的 OpenAPI 生成、六玩法 JSON 与原生 schema 匹配、订单已知零/未知值和每笔付款分离、准备context分页与禁止环境覆盖。子任务记录另列 UI/auth/表单定向测试，重叠套件不累加为独立测试总数。

原生Catalog checkout追加3文件21项定向unit通过，覆盖可选码/空码、action前完整持久化、未知与无URL后原请求重试、禁新参与及下架旧版恢复、账号/目标/版本隔离与存储失败。[浏览器验证](./verification/browser.md)另有8个展开case的真实UI/D1场景源码，尚未执行；不把hook替身或SSR单元当浏览器证据。

公共/管理员 registry、scope、订单金额 ISO mapper 已由总控合入共享入口，客户端按app/admin scope分别加载 `Promotion.Customer` / `Promotion.Admin` 文案。Billing 页面关闭 Stripe 时保留提示和本地资产/承诺历史，只禁收款区域；订单金额视图复用该次已授权查询，不多查一次。新收款可用性由 Commerce 原生 readiness 决定。

全局 lint/typecheck/build/integration/E2E/browser/fallow、统一生成、菜单和迁移/provider 证据归总控协调的验收窗口。不能把组件源码或 fake-provider 单元测试写成已通过真实浏览器或 Stripe 验收。此任务未执行迁移、部署或真实 provider 写入。


## D4发码恢复的有限状态与证据

| 状态/事件 | 后台动作与不变量 | 证据入口 |
| --- | --- | --- |
| 无描述符，首次有效提交 | 先保存并精确读回原body/key，才可POST；原子生成不等于兑换 | code-issuance-draft.test.ts、PB-ISSUE-01/03 |
| POST回复丢失，关闭/刷新 | 保留原key/所有日期；不自动提交、不换key | PB-ISSUE-01/03 |
| 精确读无批次或失败 | 结果仍未确定；不得创建替代批次 | persistence/schema用例、PB-ISSUE-04 |
| 同key同参显式重放 | 全部原身份与明文码，显示当前批次/单码停用 | PB-ISSUE-01/03 |
| 原生前置拒绝 | 显式纠错，保留原body+最新更正，沿同key；拒绝不取消key | 持久化状态用例、PB-ISSUE-06/07；Core竞争SOURCE |
| 已提交同key变参/收据损坏 | request_conflict/not_ready；原key读实际赢家及九项差异，无替代生成 | Core native发行测试；SDK变参分支/SSR差异显示 |
| 存储损坏/不可访问 | 阻止新发码；保留精确查询和普通历史核对 | 纯持久化用例、PB-ISSUE-04 |
| 撤权/失效凭据/错误scope或audience | 实时拒绝；不把key当授权，不回退新批次 | facade用例、PB-ISSUE-01/02/05 |
| 完整原回执已核对 | 显式开始另一批次才移除匹配描述符；后续有效提交新命令 | 纯持久化移除用例 |

本次D4验证为private SOURCE：本轮5文件71项表单/持久化/精确请求/schema/facade定向unit及此前2文件35项既有契约/权限unit已通过；新增tests/integration/promotion-code-issuance-recovery.test.ts与tests/e2e/promotion-code-issuance-recovery.test.ts仅为真实generated SDK/D1/Playwright场景源码，未执行。前者通过注册adminApiApp真实提交后丢回复，后者从实际后台配置/发布和发码开始，不seed成功batch，丢包仅匹配实际Vinext同origin/path、相同next-action/x-rsc-action命名的createPromotionCodeBatchAction、完整原body/key及实际100码提交；Core schema/单一migration、SDK统一生成与全部真实执行由总控完成。历史兑换/浏览器通过记录不证明本次发码恢复。
