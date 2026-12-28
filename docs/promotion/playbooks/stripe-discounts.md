---
schema: document
status: active
description: 在系统后台准备黑五七折Coupon及PromotionCode、绑定活动、核验购买与恢复未知操作。
---

# Stripe 折扣：在本系统完成黑五活动

> [文档地图](../../README.md) · [领域入口](README.md)

例子是“11 月 27 日至 12 月 1 日新采用黑五优惠，指定商品减免 30%，即付原价的 70%，最多使用 100 次”。运营在本系统后台准备 Coupon、创建输入码、核验、绑定活动、停用和恢复；日常无需先到 Stripe Dashboard 手工创建对象。凭据、账户模式和商品价格绑定仍是首次 setup 的工作。

**支持状态：已实现；真实Sandbox一次购买与monthly首单P0闭环已通过，续费/退款/返积分及其他配置仍待验。** [资源领域说明](../commerce/resources.md)记录 fake-provider/安装版 SDK 的实际测试范围；[Surfaces](../surfaces.md)记录页面/action 支持。这是一个后台内完成的多步流程，现有原生服务没有一次事务同时创建 Coupon、Promotion Code 并激活活动的“单按钮全成功”契约。

验证案例：[PB-DISCOUNT-01 准备与绑定](../verification/scenarios.md#pb-discount-01)、[PB-COMBINED-01 折扣+返积分+欢迎礼包](../verification/scenarios.md#pb-combined-01)、[PB-ORDER-01 预期与逐笔实际订单](../verification/scenarios.md#pb-order-01)。P0 one_time r9与monthly首单r1实际通过：后台创建Coupon/Code、sync/recover、发布/暂停恢复、Hosted Checkout付款、各1个原事件真实转发200、原购买500积分/ledger及禁用后原key恢复原Session。两条均为500美分×12.5%，quote/provider/native折扣63、现金437、差额0；不是本页30%/100次配方。Code使用1次/inactive、Coupon missing、临时Catalog/runtime移除与原订阅取消均独立核验；一次购买清理不表示退款。旧失败保留，P1/P2激活和P3源码的后续接受、续费/退款/返积分/失败/cap-expiry缺口统一见[验证总览](../verification/README.md)。

## 三个对象与四个时间

| 对象/时间 | 归属和用途 |
| --- | --- |
| Coupon | 折扣配方：百分比/固定金额、持续策略、Stripe 商品和总限制 |
| Promotion Code | 用户输入码及额外条件：customer、最低金额、首次交易、码次数/截止，引用本地 Coupon operation |
| 实际 Discount | Stripe 购买/订阅上真正采用的优惠结果；不能用本地配方当付款证明 |
| campaign `startsAt/endsAt` | 允许新的活动采用，不是已有订阅优惠的结束时间 |
| Coupon `redeemBy` / Code `expiresAt` | 远端允许新兑换的截止 |
| Coupon `duration` | 已采用优惠的持续策略，独立于招募窗口 |
| `sessionGraceSeconds` | 已采用优惠后创建/恢复 provider 购买的有界时间条款，当前取值 1800–86400 秒 |

百分比单位是基点：`3000` 表示减 30%，不是七折里的“70”。价格/固定优惠/最低消费使用货币最小单位，USD `1000` 表示 10 美元。provider 时间使用 UTC 毫秒且整秒，不能把秒值直接填到毫秒字段。

## 准备环境与活动身份

1. 按[项目 setup](../../setup.md)和[现有 Stripe binding](../../../apps/starter/catalog-bindings/stripe.json)配置实际账户、test/live 和商品/价格。资源适配器会用凭据读回账户和模式核对，输入一个账户 ID 不会切换凭据或授权。
2. 对应凭据需支持账户/余额读取、Coupon 读写/删除、Promotion Code 读写。缺权限时保留错误，不能降级成“已准备”。精确权限与 runtime 见 [资源领域说明](../commerce/resources.md)。
3. 先创建未激活的 `checkout_discount` 草稿，获得真实 campaignId。草稿可以暂时省略 `checkoutDiscount`，但发布 schema 要求有真实资源绑定，避免活动和资源互相等待。
4. 确认 intended revision 和稳定 rule key。本例第一次发布 revision=1、key=`black-friday-code`。活动内入口固定只读绑定；独立资源入口选择现有活动与折扣规则，并显示下一目标 revision。由 [promotionResourceCommand](../../../packages/saas-server/src/modules/administration/promotion/forms.ts) 调用 `checkoutDiscountRevisionId` 生成精确 revisionId；不要手工拼接 native revision 字符串。

**已实现；成功资源路径与上下文失败禁写已有各自有限证据：** [context loader](../../../packages/saas-server/src/modules/promotion/discounts/resources/context.ts)和 [runtime](../../../packages/saas-server/src/composition/promotion/discounts.ts)从已认证 Stripe provider 读取 `scope`，提供本地商品与 Stripe Product/Price 对照、同 scope 的 ready/enabled Coupon 分页及 `productsComplete/warnings`。[资源表单](../../../packages/saas-admin/src/features/promotions/_components/stripe-resource-form.tsx)已自动填入只读账户/模式，提供商品多选、父 Coupon 选择与加载更多，并显示不完整/不可用警告；context 未取得或加载失败时不能提交准备、创建或导入。常规配置按本系统的实际选项操作；高级导入仍需远端对象 ID。E2E-6通过context失败时禁写且不存operation；成功资源路径的真实Sandbox范围见上方总览，未运行的导入和限制组合不能由此继承。以下字段示例只说明原生ID关系；create/import仍重新核验对象。

## 在后台准备并创建 Coupon

源码入口为 `/admin/promotions` 的 Stripe 资源区域，见 [资源表单](../../../packages/saas-admin/src/features/promotions/_components/stripe-resource-form.tsx)和[资源列表](../../../packages/saas-admin/src/features/promotions/_components/stripe-resources.tsx)。以下是完整 `AdminPromotionResourceFormInput`，只是字段示例；替换三个 `replace` ID 后，按真实表单填写，不意味着页面支持粘贴 JSON。

```json
{
  "scope": { "provider": "stripe", "accountId": "acct_replace", "mode": "test" },
  "campaignId": "replace-with-campaign-id",
  "campaignRevision": 1,
  "ruleKey": "black-friday-code",
  "requestKey": "black-friday-coupon-v1",
  "terms": {
    "kind": "coupon",
    "discount": { "kind": "percent", "basisPoints": 3000 },
    "duration": { "kind": "once" },
    "productIds": ["prod_replace"],
    "maxRedemptions": 100,
    "redeemBy": 1796083200000
  }
}
```

先 `prepare` 保存本地固定条款，再 `create` 执行远端操作。也可以直接使用 `create`，它内部先保存同样的准备记录。保存返回的 `operationId`、`requestKey`、providerObjectId 和状态；`ok:true` 只表示取得操作记录，须确认 `status:"ready"`、`desiredState:"enabled"` 及核验结果才可继续。

这里的 `productIds` 是 **Stripe Product IDs**；活动中 `conditions.productRefs` 则是 **Catalog DefinitionRefs**。两者都应对应实际购买的商品，不可互换。Coupon 商品列表空数组意味着不限制商品，本例刻意不留空。`duration.kind:"once"` 表达一次应用的持续策略，不是整个活动只能用一次；活动总次数由另一个 cap 控制。

## 再创建 Promotion Code

保留相同活动/目标版本/规则，使用不同 requestKey。`couponResourceId` 填上一操作的本地 operationId，不填远端 coupon ID：

```json
{
  "scope": { "provider": "stripe", "accountId": "acct_replace", "mode": "test" },
  "campaignId": "replace-with-campaign-id",
  "campaignRevision": 1,
  "ruleKey": "black-friday-code",
  "requestKey": "black-friday-code-v1",
  "terms": {
    "kind": "promotion_code",
    "couponResourceId": "replace-with-local-coupon-operation-id",
    "code": "BLACKFRIDAY",
    "customerId": null,
    "expiresAt": 1796083200000,
    "maxRedemptions": 100,
    "firstTimeTransaction": false,
    "minimumAmountMinor": null,
    "minimumAmountCurrency": null
  }
}
```

本例不限制首次交易、customer 或最低金额。若设最低消费，金额和币种必须一起有值；若限制首次交易，provider 的真实历史决定是否可用，不能用本地预览替代 Stripe 的裁决。受限父 Coupon 要求子码有不更宽的截止和次数，子码不能放大父对象的许可。码规范化为大写，输入匹配不区分大小写；这与[权益兑换码](./redemption-codes.md)不同。

## 绑定、发布和激活

两步资源均 ready 后，更新此前草稿为完整 `CampaignTerms`。替换 operationId 和 Catalog 商品引用；操作 ID 指向 **Promotion Code 本地操作**。

```json
{
  "name": "黑五七折输入码活动",
  "startsAt": 1795737600000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 100,
    "userClaims": 1,
    "userPeriodClaims": 1,
    "budgetUnits": 0
  },
  "rules": [
    {
      "key": "black-friday-code",
      "kind": "checkout_discount",
      "conditions": {
        "verifiedOnly": true,
        "personalOnly": true,
        "productRefs": [{ "id": "pro-monthly", "revision": 1 }]
      },
      "checkoutDiscount": {
        "resourceOperationId": "replace-with-local-promotion-code-operation-id",
        "sessionGraceSeconds": 1800
      },
      "combinesWithReferral": true
    }
  ]
}
```

按[通用发布](./configuration.md)重新预览、以最新 expectedVersion 更新并发布，最后激活。`draftVersion` 是并发编辑版本，`campaignRevision` 是发布版本，不能混用；中途其他人发布导致 intended revision 变化时要重新核对资源绑定，不能强行沿用旧 revisionId。

不需要输入码的自动活动可建立独立 rule/campaign，绑定 **Coupon 本地 operationId**，并为该实际目标版本准备匹配的资源。不要让两个同时适用的自动规则竞争：selector 返回 `ambiguous`，没有自动“挑最大折扣”的优先级字段。只有明确选中的一个优惠进入购买。

`budgetUnits:0` 表示本例没有积分成本，现金优惠不是积分包。Checkout 的参与次数和 provider 的兑换次数仍是不同约束；不能把“采用过一次”和“已付款一次”当作同一个计数。

## 买家路径和核验结果

客户端只提交商品选择、稳定购买 requestKey 与优惠选择，金额、actor、target、provider scope 和实际资源都由服务端确认。优惠选择的完整原生值示例：

```json
{
  "code": "BLACKFRIDAY"
}
```

它是 `CheckoutDiscountSelection`，不是完整购买请求。完整购买的其他字段仍按 [Commerce contracts](../../../packages/saas-server/src/modules/billing/commerce/contracts.ts)和现有结账 schema；不要把 code 放入权益兑换输入。

| 路径 | 实际消费来源 | 需保留的证据 |
| --- | --- | --- |
| Catalog 新商品 Checkout | [Commerce service](../../../packages/saas-server/src/modules/billing/commerce/service.ts)、[Stripe adapter](../../../packages/saas-server/src/modules/billing/commerce/stripe.ts) | 原 purchase/admission、discountSnapshot、Checkout session 与真实付款事实 |
| 现有套餐 Subscription / Payment Element | [legacy 适配](../../../packages/saas-server/src/modules/promotion/discounts/checkout/legacy.ts)、[billing actions](../../../apps/starter/generated/actions/billing.ts) | 原购买 requestKey、冻结优惠、订阅/支付身份及其真实付款结果 |

输入码使用实际 `promotion_code` 远端 ID，不能偷偷改为它底层 Coupon ID，否则 customer/最低金额/首次交易限制可能失效。显式无效码不回退为自动优惠。已有订阅变更、试用和按比例计费是否能采用，仍服从对应购买路径的限制；不把原生选择器存在写成所有变更都可享折扣。

假设可信商品小计为USD20.00，减30%的预计小计为USD14.00；税、账单调整和实收仍取provider事实。优惠admission在provider前占共享次数，计数是准入/保留名额，不是成交数；当前无自动release，放弃、创建失败或未知也可能占用，不按TTL或未付订单数释放。Checkout按当前revision limits准入，usage仍跨revision累计，见[统一架构](../architecture.md#结构性发现与处置方向)。成功页或零元完成不证明合格现金。

订单的 `orderFacts.expected` 只保留初次结账预期，`payments[]` 每个规范化经济付款各一条，续费单独展示，不能合为初次订单的累计“实付总价”。历史缺失金额为 `null`，不能报零；完整事实的零优惠才是 `discountState:"none"`。续费不能拿首次 `once` 优惠作 expected/actual 对比，使用 `not_comparable` 等真实状态；见[订单事实说明](../commerce/orders.md)和[原生订单契约](../../../packages/saas-server/src/modules/billing/commerce/orders/contracts.ts)。

年付本身较低的基准价属于商品价格；如果活动明确允许年付商品，优惠会作用于该商品基准价。返积分与折扣是否同享由 [referralPayment.combinesWithDiscount](./referrals-and-rebates.md)独立决定，不由 `combinesWithReferral` 代替。

## 其他可配置配方

| 需求 | 实际字段 | 注意 |
| --- | --- | --- |
| 优惠 10 美元 | `discount:{kind:"amount",amountMinor:1000,currency:"usd"}` | 只支持一种货币的固定金额，不把多币种视为自动换算 |
| 已采用后持续 3 个月 | `duration:{kind:"repeating",months:3}` | 3 个月不是“前三笔付款”，也不是活动招募期 |
| 一直优惠 | `duration:{kind:"forever"}` | 只有明确业务承诺才选；活动停止不撤销已有订阅 Discount |
| 限一个 Stripe customer | `customerId` | 真实 customer 身份，不是本地 userId |
| 已有远端对象 | `import({...prepareInput,providerObjectId})` | 提供完整预期条款并精确核验，不是只录入 ID 就激活 |

这些对象条款不可原地改配方；新配方使用新操作身份和匹配的新活动版本，保留历史。原Checkout未知时保留原purchase/admission/provider身份；超过安全horizon不换key重建。purchase已保存原Session但admission未关联时，C2修复使同key重放补齐同一Session，冲突仍拒绝；main定向真实D1已通过，修后完整检查待验。不意味着未知provider创建已可自动核对/释放，具体边界见[统一架构](../architecture.md#结构性发现与处置方向)。

## 未知、漂移与停止

| 状态/问题 | 运营动作 |
| --- | --- |
| `prepared` | 原固定命令已保存，继续原 create/recover，不另起操作 |
| `writing/busy` | 有其他执行持有 lease；读原 operation，等待其完成或由原 recover 接续 |
| `unknown`，网络超时 | 可能已创建。先 get，后 sync/recover 同一 operation；禁止换 requestKey 重建 |
| `recovery_incomplete/provider_duplicate` | 缺乏完整扫描或发现重复，保留待核对；“这一页没找到”不等于不存在 |
| `needs_attention/rules_mismatch` | 核对实际 scope、条款、metadata 与 Coupon 关系；不能忽略漂移强行采用 |
| 超过原始安全重试期限 | 按[资源恢复政策](../commerce/resources.md)只沿原对象核对；不能靠新键规避 provider 幂等保留边界 |
| 需要停止新采用 | 暂停 campaign，并对相应资源 disable；本地 disabled intent 先阻止使用，远端结果未知继续原操作恢复 |
| 停用后仍见旧订阅优惠 | 停用影响未来使用，不删除已附着 Discount，也不自动取消既有 Checkout；检查原承诺 |
| Stripe 未配置但用户仍有本地赠包 | 保留本地历史和 Billing 查询；不要把全部促销历史绑到 Stripe SDK 初始化 |

管理员输入和权限由 [admin service](../../../packages/saas-server/src/modules/administration/promotion/service.ts)保护，public 客户不能执行资源写入。文档owner没有执行provider操作；主控已接受上方两条P0首单，后续真实退款/返积分/续费/失败恢复、远端次数/截止边界及其他商品配置仍须分别验收。
