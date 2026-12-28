---
schema: document
status: active
description: 邀请注册奖励与被邀请人前N笔合格付款返积分的配置、组合与核对实例。
---

# 邀请注册与前 N 笔付款返积分

> [文档地图](../../README.md) · [领域入口](README.md)

同一个邀请可以有两类独立奖励：被邀请人首次验证后送邀请人 100 积分；被邀请人在验证后 90 天内的前 3 笔合格付款，等待 7 天后按实收金额返积分。新用户自己的[无邀请欢迎礼包](./welcome-gifts.md)保持独立，不能要求必须填邀请码才有默认礼包。

**支持状态：注册归因、准入和返积分服务已有源码；完整支付/退款/页面流程待整合验收。** 精确声明见 [Referrals](../../../packages/saas-server/src/modules/promotion/referrals/contracts.ts)、[付款返积分](../../../packages/saas-server/src/modules/promotion/referral-payments/contracts.ts)及 [campaign schema](../../../packages/saas-server/src/modules/promotion/schemas/campaign.ts)。[返积分 runtime](../../../packages/saas-server/src/modules/promotion/referral-payments/recovery.ts)把可信成交、冻结参与、Core 与 Billing 连起来；存在实现不能替代真实 Stripe 收款或 D1 验收。

验证案例：[注册邀请](../verification/scenarios.md#pb-referral-01)、[前N笔返积分](../verification/scenarios.md#pb-rebate-01)、[折扣与欢迎礼包联合](../verification/scenarios.md#pb-combined-01)、[原source退款撤回](../verification/scenarios.md#pb-refund-01)。各链的付款、受益人和账本证据分别核对。主控新P0 one_time/monthly首单已证明真实折扣付款和购买积分，没有邀请返积分参与，不能据此宣布本页前3笔/等待7天或退款返积分通过。最新P1r4已真实付款并获得原购买500积分，但history停在sessions、返利receipt为review/incomplete_history、Claim0/Reward0；未返利、未退款，waiting/credited承诺仍未通过。P2/P3/P4远端也未验；精确接受见[主控总览](../verification/README.md)，推进边界见[统一架构](../architecture.md#成交到返利成功未完成与恢复)。

## 例一：有效邀请注册，邀请人得 100 积分

沿[通用步骤](./configuration.md)创建独立 campaign。引用真实的 [7 天积分单位包](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json)，数量 100，积分各自从原开始时间起 7 天有效。

```json
{
  "name": "邀请新人首次验证送100积分",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 1000,
    "userClaims": 1,
    "userPeriodClaims": 1,
    "budgetUnits": 100000
  },
  "rules": [
    {
      "key": "referral-verified",
      "kind": "referral_registration",
      "conditions": { "verifiedOnly": true, "personalOnly": true },
      "reward": {
        "packageRef": { "id": "promotion-reference-credit-7d", "revision": 1 },
        "quantity": 100,
        "budgetUnits": 100,
        "delaySeconds": 0
      },
      "combinesWithReferral": true
    }
  ]
}
```

邀请注册的 actor 是被邀请人，受益者是持久归因中的邀请人个人空间。`userClaims:1` 限制每个被邀请人的这次准入，不是“邀请人最多邀请一个人”。当前契约没有独立的邀请人累计积分上限字段；需要该业务限制时必须先增加真实规则支持，不能用一个虚构的 `maxReferrerCredits` 配置冒充。

## 从链接到实际奖励

1. 已验证且未封禁的用户由可信适配器调用 `getMyCode/getMySummary` 获得稳定邀请码；用户中心源码提供分享入口，见 [Surfaces](../surfaces.md)。
2. 新用户访问本地化 `/r/[code]`。链接先捕获候选再去注册；不是访问一次就算一笔邀请。候选的首个有效链接、显式输入优先和 30 天 TTL 由 [Engagement](../engagement/README.md)定义。
3. 真正创建账号时固定来源。密码/Passkey 原生请求有可选 `referralCode`；是否有可见输入栏以注册表单为准，不能把后端字段写成已有 UI。Google 新注册使用保留的候选来源。
4. 第一次验证选择当时活动快照并固定 enrollment。注册未验证、已有账号登录、重复验证、后来换一个分享链接都不生成新的归因奖励。
5. Core 原子受理后，邀请人查看自己的 Reward/Billing 资产；被邀请人独立查看自己的欢迎礼包。邀请计数与到账计数不是同一指标。

默认礼包与邀请注册双方均要 `combinesWithReferral:true`。一项匹配的默认礼包不允许同享时，默认礼包优先，邀请奖励被排除；归因记录本身仍保留。规则完整裁决只由 [selectOnboardingOffers](../../../packages/saas-server/src/modules/promotion/onboarding/policy.ts)维护。

## 例二：前 3 笔合格付款，90 天内，每 10 美分返 1 积分

这是完整 `CampaignTerms`。`pro-monthly@1` 是当前 Catalog 中实际存在的固定商品引用；fork 需选择自己的商品、实际 provider 绑定及币种。本例用 7 天积分单位包，返积分从原奖励开始时间起 7 天到期。

```json
{
  "name": "邀请前3笔付款返积分，90天资格，7天等待",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 3000,
    "userClaims": 3,
    "userPeriodClaims": 3,
    "budgetUnits": 3000000
  },
  "rules": [
    {
      "key": "referral-first-three-payments",
      "kind": "referral_payment",
      "conditions": { "verifiedOnly": true, "personalOnly": true },
      "referralPayment": {
        "firstPayments": 3,
        "paymentWindowSeconds": 7776000,
        "waitingSeconds": 604800,
        "combinesWithDiscount": false,
        "productRefs": [{ "id": "pro-monthly", "revision": 1 }],
        "reward": {
          "kind": "amount_ratio",
          "packageRef": { "id": "promotion-reference-credit-7d", "revision": 1 },
          "currency": "usd",
          "quantityNumerator": 1,
          "minorDenominator": 10,
          "maximumQuantity": 1000,
          "budgetUnitsPerQuantity": 1,
          "validitySeconds": 604800
        }
      },
      "combinesWithReferral": true
    }
  ]
}
```

| 条款 | 用户会感受到的结果 |
| --- | --- |
| `paymentWindowSeconds:7776000` | 从首次验证原锚点起 90 天内的付款可参与，排除结束边界；不是活动绝对 endsAt，也不是等待期 |
| `firstPayments:3` | 对可信、满足条款的规范化付款排前 N；一个付款的多条 webhook/账单行不变成多笔 |
| `waitingSeconds:604800` | 原支付时间后等待 7 天；等待结束不保证已到账，仍需真实受理/履约 |
| `combinesWithDiscount:false` | 排除使用现金折扣的付款；想同享时改为 true 并发布新条款，旧参与仍用旧条款 |
| `maximumQuantity:1000` | 每笔奖励最多 1000 个单位包；不是整个邀请人的累计上限 |
| `productRefs/currency` | 精确 Catalog 版本和币种，不把不同商品/币种按标价混算 |

返积分的整数换算、排序和退款计算以 [Commerce selector](../../../packages/saas-server/src/modules/promotion/referral-payments/policy.ts) 为唯一来源。业务文案应写“每 10 美分合格实收返 1 积分，单笔上限 1000”，而不是含糊的“返 10%”：积分与美元没有内建等价汇率。

需要“每笔固定送 100 积分”时，用下列完整 `ReferralPaymentRule` 替换上例的 `referralPayment`。`fixed_package.terms.delaySeconds` 会和 `waitingSeconds` 合计，本例不加额外延迟。

```json
{
  "firstPayments": 3,
  "paymentWindowSeconds": 7776000,
  "waitingSeconds": 604800,
  "combinesWithDiscount": false,
  "productRefs": [{ "id": "pro-monthly", "revision": 1 }],
  "reward": {
    "kind": "fixed_package",
    "terms": {
      "packageRef": { "id": "promotion-reference-credit-7d", "revision": 1 },
      "quantity": 100,
      "budgetUnits": 100,
      "delaySeconds": 0,
      "validitySeconds": 604800
    }
  }
}
```

## 付款运营与预期状态

注册时只接纳付款奖励条款，不在首次验证就发这 3 笔积分。后续可信 provider 事实由 [Commerce facts](../../../packages/saas-server/src/modules/billing/commerce/facts/contracts.ts)供给，不能由成功返回页、前端事件、标价或用户自填收据替代。

1. 发布前确认商品版本、价格绑定、账户/模式和资格期限。配置允许的新参与和旧参与快照分别核对。
2. 被邀请人付款后，生产接线由scheduler有界推进历史与返利；付款事件本身不完成返利。可信内部恢复入口可推进原买家，外部客户API不能自报付款事实。一次dispatch可能只推进一页或未选中该买家，返回ok/计数不证明历史已覆盖原paidAt。
3. Enrollment固定资格和原条款但不占预算；在证据充分、原决定进入Core成功首Claim时才预留奖励，waiting路径也必须遵守原成熟时间。保留`waiting`及期满后`eligible`的既定预期，再查原claimId/rewardId和实际资产；迟到处理可直接eligible，不承诺等待期满准点到账。
4. 付款后退款/争议沿原始奖励累计冲正。保存原付款、原参与、最新 evidence、原 rewardId 和 `reversalStatus`，不要发一笔不相关的负奖励来“调平”。
5. 停止新邀请不改写旧Enrollment的比例、前N、商品和付款期限；旧revision limits准入时使用跨revision共享人口/usage。降低新版本上限不会统一收紧旧参与，原首Claim仍受真实名额、预算和可信证据约束。

个人来源是当前可证明的路径。共享团队付款不自动归因给每一个成员；没有唯一商业归因时应进入核对或不奖励，不能把成员数乘进返积分。

## 对账例子与恢复

以下只展示给定条款下的预期，实际合格金额由 Commerce 证明。

| 事实 | 预期 |
| --- | --- |
| 合格实收 `1999` 美分，前 3 笔内 | 等待 7 天后原始奖励为 199 个单位包；余数不向上取整 |
| 同笔累计合格退款 `499` 美分 | 剩余合格金额 1500，美分换算后保留 150 个单位包，累计应冲正 49；不能每次通知重复冲正 49 |
| 优惠后零元完成 | 没有现金返积分，不能按未优惠标价计奖 |
| 第 4 笔合格付款 | `ineligible/payment_limit` |
| 同一付款由 Checkout 和 invoice 等来源重复观察 | 规范化 payment identity 去重，不另占前 N 名额 |
| 付款金额、退款分摊或顺序不完整 | `review`，不把 unknown 当零，也不猜最有利金额 |

| 待核对信号 | 操作 |
| --- | --- |
| `incomplete_history/late_payment_order` | 沿原买家/扫描会话检查phase、completeThrough与原paidAt，再由受信入口有界推进；未完整保留review，不因晚到事实换原名额或把dispatch次数当完成 |
| `scope_mismatch/currency_mismatch` | 检查原 provider 账户、test/live、buyer/workspace 和币种；不要把不同账户记录拼在一起 |
| `unknown_amount/unknown_discount` | 读取缺失 provider 明细，保留 review；不从订单标价推断 |
| `reversalStatus:pending/review` | 沿原奖励累计冲正。对已承诺的原Claim/Reward，成功接受的review或原政策算出的正撤回量与原来源永久停发同批提交；provider观察本身不等于成功接受。已先发的资产仍按原来源冲正，无法追回部分保持核对，不能称余额原子冻结。source hold没有unhold，普通retry不保证剩余发放；边界见[接受决定与来源停发](../architecture.md#r2选定边界接受决定与原来源停发) |
| 同步或发奖丢响应 | 原 request/receipt/reward 重放，禁止换键制造第二份奖励 |

字段和计算边界见 [Commerce 领域说明](../commerce/README.md)、[可信付款事实](../commerce/facts.md)、[referral-payments/contracts.ts](../../../packages/saas-server/src/modules/promotion/referral-payments/contracts.ts)、[policy.ts](../../../packages/saas-server/src/modules/promotion/referral-payments/policy.ts)、[service.ts](../../../packages/saas-server/src/modules/promotion/referral-payments/service.ts)。用户界面只展示自己的脱敏邀请来源和奖励；邀请人看不到被邀请人的邮箱、订单细节或支付失败原因。
