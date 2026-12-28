---
schema: document
status: active
description: 无邀请码新用户首次验证后领取七天积分和七天功能或额度试用的真实配置。
---

# 无邀请码的新用户礼包

> [文档地图](../../README.md) · [领域入口](README.md)

用户直接注册，不填邀请码，首次完成验证后也能获得礼包。默认受益者是该账号的个人工作空间。这里分别配置“一次性 100 积分，7 天到期”和“功能试用 7 天”；自动分 7 次赠送见[有限周期礼包](./recurring-gifts.md)。

**支持状态：已实现；代表性无邀请验证至原生七期到账已通过，浏览器首期和具体配方分开验收。** [注册/验证适配器](../../../packages/saas-server/src/composition/promotion/accounts.ts)、[首次验证快照](../../../packages/saas-server/src/modules/promotion/repository/accounts/client.ts)、[新人服务](../../../packages/saas-server/src/modules/promotion/onboarding/service.ts)和 [Rewards 履约](../../../packages/saas-server/src/modules/promotion/rewards/service.ts)已存在。密码、Passkey、新 Google 账号的来源接入见 [Auth 领域说明](../engagement/auth.md)。文档owner未执行注册、数据库或页面验收；主控接受范围见[验证总览](../verification/README.md)。

验证案例：[PB-WELCOME-01 无邀请欢迎礼包](../verification/scenarios.md#pb-welcome-01)、[PB-RECOVERY-01 原快照恢复](../verification/scenarios.md#pb-recovery-01)。`integration-welcome-seven-sdk-1` 文件2/2通过真实native注册/首次验证/Enrollment/Core→原七期quantity1的全部资产、逐笔到期和晚到重放，Admin SDK配置后由fixture可信时间调用原生服务，并以SDK读持久进度7。enabled E2E-6仍只证明浏览器注册/验证、七份承诺、首grant及重登录；本页一次100积分和功能/quota配方仍未原样接受。

## 例一：一次性 100 积分，7 天有效

复用实际发布的 [promotion-reference-credit-7d@1](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json)：每包 1 积分，`explicit_grant`、`payment_once`、`expiry:{kind:"after_days",days:7}`。配置 `quantity:100` 得到 100 积分。

下面是完整 `CampaignTerms`，不是环境变量，也不包含系统生成的 campaignId。示例窗口为 2026-11-01 00:00 UTC 至 2026-12-01 00:00 UTC，结束不包含。按[准备与发布](./configuration.md)传入 `{terms:该对象}`，不会自动创建活动。

```json
{
  "name": "新人一次性100积分，7天有效",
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
      "key": "welcome-credit",
      "kind": "onboarding",
      "conditions": {
        "verifiedOnly": true,
        "personalOnly": true,
        "registeredAfter": 1793491200000
      },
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

`userClaims:1` 控制该 campaign 的新参与次数；稳定 rule key 和新人业务唯一身份共同防止重领。`budgetUnits:100` 是此例选用的每次运营成本，刚好与积分量相同仅是业务约定。包已经存在，但 fork 可以删改示例集，草稿预览仍必须验证该引用。

此例没有 `schedule`：只承诺一次奖励。也没有 `reward.validitySeconds`：积分实际到期来自包的 `after_days:7`，不依赖 Reward window 是否为空。需要改成 30 天积分时发布另一个包版本，不能只改活动窗口或在 UI 改一个展示日期。

## 例二：功能试用 7 天

复用实际的 [promotion-reference-trial@1](../../../apps/starter/catalog/packages/promotion-reference-trial/1.json)，它授予 `reference.operation-access@1`，效力取自 `grant_window`。这是参考能力，业务必须在真正的操作入口检查该权益；它不会凭空产生一个可使用的新功能页面。

另建一个 campaign，避免与积分礼包共用 `userClaims:1`：

```json
{
  "name": "新人功能试用7天",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 1000,
    "userClaims": 1,
    "userPeriodClaims": 1,
    "budgetUnits": 1000
  },
  "rules": [
    {
      "key": "welcome-trial",
      "kind": "onboarding",
      "conditions": {
        "verifiedOnly": true,
        "personalOnly": true,
        "registeredAfter": 1793491200000
      },
      "reward": {
        "packageRef": { "id": "promotion-reference-trial", "revision": 1 },
        "quantity": 1,
        "budgetUnits": 1,
        "delaySeconds": 0,
        "validitySeconds": 604800
      },
      "combinesWithReferral": true
    }
  ]
}
```

这里的 `validitySeconds:604800` 有实际含义：功能效果采用 grant window，所以从原始验证锚点起 7×24 小时有效。它不是 Stripe 的免费试用，不创建收费订阅，不会在第 8 天自动扣款，也不将用户角色改成 Pro。

需要“功能 + 额度”时，将第二例的 `packageRef` 改为已发布的 [promotion-reference-trial-quota@1](../../../apps/starter/catalog/packages/promotion-reference-trial-quota/1.json)，其余条款保留。该包包含相同功能和 `reference.monthly-operations@1` 的 100 base quota。额度采用自然 UTC 月规则；跨月的 7 天试用可能覆盖两个 quota period，不能宣传为“整个试用总共只能用 100 次”。与现有相同维度的 base quota 组合也不会机械相加，见 [Catalog 组合规则](../../../packages/saas-server/src/modules/billing/catalog/README.md)。

## 运营步骤与用户结果

1. 先确认示例引用存在于本 fork 的 Catalog manifest，业务能力/用量采集会消费相应钱包或 entitlement。积分余额可见与业务确实扣减积分是两个接入点。
2. 分别预览、保存、发布并激活两个活动。若业务只送其中一项，创建对应活动即可。不要在旧账号登录时补写注册事实来测试“新人”。
3. 使用没有邀请码的新账号注册并完成首次验证。Auth 在持久验证边界固定当时的活动版本；未验证注册、重复验证、已有 Google 账号登录都不产生新一轮礼包。
4. 服务端 `processVerifiedAccount({userId})` 确保个人空间、创建参与并调用 Core。此入口只由可信 Auth/恢复适配器使用，浏览器不能自报 `verifiedAt`、受益人或包。
5. 先核对Enrollment是否已链接成功Claim，再核对Reward与Billing资产。Enrollment只固定资格，尚未预留奖励；首Claim才按原revision条款预留，仍可能因共享名额/预算永久拒绝。一次性积分应只有一笔原始赠送、一个实际到期日；功能试用有独立grant window。边界见[统一架构](../architecture.md#结构性发现与处置方向)。
6. 用户查询源码在 `/dashboard/promotions`；页面/部署可用性及显示结果见 [Surfaces 支持说明](../surfaces.md)。原生查询可返回 `planned/succeeded/pending/nextStartsAt` 和 Reward 状态，不把 `pending` 当成已到账。客户概览的 `admission` 区分尚未受理、已有Claim和最近一次未受理；`rejected`本身不表示永久终止恢复。可选 `rejectionCode` 只保留[客户契约](../../../packages/saas-server/src/modules/promotion/customer/contracts.ts)允许公开的业务原因，例如 `budget_exhausted` 与 `not_ready`，页面复用对应翻译；内部或未知原因只显示通用未准入，不泄露身份/关联细节。该反馈能力已通过实际概览/API mapper/schema与三locale组件的定向unit、首次验证Client/D1及PB-WELCOME-01/02浏览器回归；范围和整体检查限制见[修复Task](../../../.controller/promotion/verification/repairs/onboarding-feedback.md)。

若同时命中积分和试用两个默认规则，双方都能按各自 campaign 受理；若同一 campaign 放两个规则，须考虑共享的用户/周期限额。当前例子的 `combinesWithReferral:true` 让两种欢迎礼包不排斥邀请注册或付费邀请条款，但邀请规则也必须明确同意组合，见[邀请手册](./referrals-and-rebates.md)。

## 异常与恢复

| 情况 | 核对对象 | 恢复方式 |
| --- | --- | --- |
| 注册了，但没有验证 | 注册事实的 `verifiedAt/offersJson` | 正常完成验证；不能通过再次注册来补领 |
| 验证后个人空间暂不可用 | `OnboardingReceipt.pending`、原注册记录 | 修复空间准备后调用新人服务原用户恢复；不创建另一个用户 |
| 活动后来才发布 | 首次验证快照 | 不能把当前 latest 活动当作当时 offer；本手册不承诺旧账号追溯补发 |
| `limit_reached/budget_exhausted` | enrollment 的 `rejectionCode` 和 campaign 使用量 | 当前服务把这类拒绝视为终止拒绝；增加预算不会自动重新处理它，需 owner 明确补救路径后再运营 |
| Claim 已受理，Reward pending/blocked | 原rewardId、固定包、Billing回执及source hold | 临时失败修复后可授权retry；hold永久停止未发效果且无unhold，不清除参与身份重领 |
| 恢复发生在第 8 天 | 原 `startsAt` 与真实资产到期 | 按原始时间恢复；没有“从重试起再给 7 天”的自动续期 |
| 验证快照固定后停止新人活动 | 原快照/Enrollment 与 Claim | 当前实现沿原版本和原始资格恢复，不因暂停/结束/关闭新参与重新拒绝；预算及真实身份仍需通过。开关关闭时首次验证固定空快照，之后打开不补造旧资格 |

详细的首次验证原子边界、归因和恢复语义由 [Engagement](../engagement/README.md) 与 [Rewards](../rewards.md) 拥有。没有单独的“清零新人资格”或“给所有旧用户补齐礼包”界面承诺。
