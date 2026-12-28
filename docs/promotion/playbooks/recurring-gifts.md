---
schema: document
status: active
description: 从首次验证锚点有限发放七次礼包、独立积分到期与延迟恢复的配置及运营。
---

# 有结束条件的周期礼包

> [文档地图](../../README.md) · [领域入口](README.md)

例子是“新人验证后立即获得 20 积分，以后每隔 24 小时再发一次，共 7 次；每笔积分从各自原始开始时间起 2 天有效”。不需要邀请码，不需要每天回来点击，也不依赖 Stripe 续费。若要每天主动领取，使用[打卡](./check-ins.md)。

**支持状态：已实现；七期×20 D1履约、真实native注册→七期SDK与浏览器首期已有通过证据，后六期UI及生产调度仍待验。** [planner](../../../packages/saas-server/src/modules/promotion/rewards/planning.ts)固定有限 occurrence，[Core](../../../packages/saas-server/src/modules/promotion/claims/service.ts)创建持久 Reward，[Rewards service](../../../packages/saas-server/src/modules/promotion/rewards/service.ts)负责履约/恢复。完整规则由 [Rewards 领域文档](../rewards.md)拥有；本页只给玩法和运营实例。

验证案例：[PB-WELCOME-02 有限周期](../verification/scenarios.md#pb-welcome-02)。`integration-rewards-seven-periods-2` 文件11/11通过：七期各20、两天有效，原due/资产/ledger、末期丢回复、+9d/+30d不复活和无第八份；此例从持久Claim/Reward开始，包为合成Catalog。`integration-welcome-seven-sdk-1` 文件2/2另证明真实native注册/首次验证→Enrollment/Core→全部七期quantity1/1h窗口及SDK持久进度7。两者不是同一条配置链；enabled E2E-6的七期/quantity3仍只到首grant和重登录。手册完整配置经注册至全部七期、后六期UI、周/月及wall-clock调度仍待，详见[验证总览](../verification/README.md)。

## 完整活动条款

使用已发布的 [promotion-reference-credit-unit@1](../../../apps/starter/catalog/packages/promotion-reference-credit-unit/1.json)：每包 1 积分，`after_days:2`，所以每期 `quantity:20`。下列是 `CampaignTerms`，沿[通用发布步骤](./configuration.md)创建独立 campaign。

```json
{
  "name": "新人连续7次赠送，每次20积分，各自2天有效",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 1000,
    "userClaims": 1,
    "userPeriodClaims": 1,
    "budgetUnits": 140000
  },
  "rules": [
    {
      "key": "welcome-daily-seven",
      "kind": "onboarding",
      "conditions": {
        "verifiedOnly": true,
        "personalOnly": true,
        "registeredAfter": 1793491200000
      },
      "reward": {
        "packageRef": { "id": "promotion-reference-credit-unit", "revision": 1 },
        "quantity": 20,
        "budgetUnits": 20,
        "delaySeconds": 0,
        "validitySeconds": 172800
      },
      "schedule": {
        "interval": "day",
        "every": 1,
        "occurrences": 7,
        "endsAfterSeconds": 604800
      },
      "combinesWithReferral": true
    }
  ]
}
```

一次参与预留 7×20=140 成本单位，产生 7 个稳定发生期，而不是扣 7 个 `userClaims`。活动总预算 140000 配合 1000 次参与只是此例的上限选择。不要只为第一期预留 20，否则后续承诺没有完整预算依据。

## 七次发放，不是七天所有积分同时清空

设首次验证原始锚点为 `t0`。下表在没有额外 delay 的本例成立；准确规划来自同一个 planner。

| 发生期 | 原始开始 | 该笔积分到期 |
| --- | --- | --- |
| 0 | t0，立即 | t0 + 2 天 |
| 1 | t0 + 1 天 | t0 + 3 天 |
| 2 | t0 + 2 天 | t0 + 4 天 |
| 3 | t0 + 3 天 | t0 + 5 天 |
| 4 | t0 + 4 天 | t0 + 6 天 |
| 5 | t0 + 5 天 | t0 + 7 天 |
| 6 | t0 + 6 天 | t0 + 8 天 |

`endsAfterSeconds:604800` 限制新的发生期开始，结束边界不包含；它不会裁短最后一笔积分的包到期日。本例明确允许最后一笔在参与发放期结束后仍剩 1 天有效。`reward.validitySeconds:172800` 同时给各 Reward 两天 window，但钱包资产仍由包中 `expiry` 定义；改变该 window 不等于修改包的 `after_days`。

活动的绝对 `endsAt` 控制谁还能加入；已有人的有限计划从其原始锚点继续。`OnboardingProgress.endsAt` 当前从奖励 window 汇总，本例可为 t0+8 天，不能用它宣称“还会继续发放到第 8 天”。发放截止查看固定 schedule，实际资产到期查看 Billing / `assetExpiresAt`。

## 更换节奏时改哪里

以下是完整 `PromotionSchedule` 备选值，替换上例的 `schedule`；独立的新活动或未发布草稿先重新预览预算。

```json
{
  "interval": "week",
  "every": 1,
  "occurrences": 4,
  "endsAfterSeconds": 2419200
}
```

它承诺 t0、t0+7、t0+14、t0+21 天四次，28 天截止。若仍每期成本 20，单次参与成本为 80。把 `occurrences` 改为 4 并不自动调整活动总预算。

月/年节奏同样有 `interval:"month"|"year"`，始终必须给有限 `occurrences`，当前上限 120。月末/闰日从原始 UTC 日历锚点计算并截短，不把上次截短后的日期当作下次锚点。`day/week` 使用固定时长，不是按用户时区每天凌晨发放。没有 `catchUpPolicy`、`skipMissed`、无限次数或自定义脚本字段。

## 运营与用户观察

1. 确认这个 fork 保留了 2 天参考包及其钱包；准备活动，预览全部计划和预算，发布后单独激活。
2. 新账号直接注册并首次验证。不要要求填邀请字段，也不要让用户调用一个可自行指定锚点的“开始计划”接口。
3. 记录Enrollment的campaignRevision、startsAt和claimId。Enrollment只固定资格；成功首Claim才预留七期完整成本并保存每期身份/包/数量/时间，未成功时可能因共享限额永久拒绝。已有Claim的计划不因改版迁移；旧revision limits仍与其他版本共享usage，见[统一架构](../architecture.md#结构性发现与处置方向)。
4. 到期执行依赖环境中实际接好的 scheduler / 恢复入口。源码的 `recover({limit})` 是可调用边界，不能据此承诺某生产环境每分钟都已配置 cron。
5. 用户应分别看到计划进度、下一次开始与各批到账/到期。七期不提前成为可花的 140 积分；`pending` 也可能是未来尚未开始的发生期。

功能试用可以单独采用[七天试用活动](./welcome-gifts.md)，两个 campaign 同时命中。有限发放与试用的终点要分别披露；邀请组合仍由两边 `combinesWithReferral` 决定。

## 延迟、停止和恢复

| 场景 | 操作原则 |
| --- | --- |
| 调度晚了 3 天 | 恢复原 Reward；其 `startsAt` 和到期保持原值。已过期发生期不会从现在重新获得两天寿命 |
| 调用方丢失成功响应 | 重读原回执或 retry 原 rewardId；稳定来源防止同一期重复到账 |
| 第一期 blocked | 排查包引用、Billing拒绝及source hold/cancel；临时失败可授权retry。hold永久停止未发效果且无unhold，不会可逆冻结已发余额；不要重建计划 |
| 修改活动为每天 30 积分 | 新 revision 只影响后续新参与；已固定的 20 积分计划不迁移 |
| 暂停活动 | 阻止新参与，已经持久受理的七期继续按原承诺恢复 |
| 需要提前停止某个既有计划 | 这不是普通 pause；Rewards 有单 Reward 的可信 cancel 边界，但整份计划批量取消、授权和 UI 需确认。不可宣传已有“一键取消所有剩余期”按钮 |
| 剩余次数/下一期看起来异常 | 同时核对 `planned/succeeded/pending/blocked/canceled`；不要只用余额反推发放进度 |

精确月历、资产 expiry、冲正与取消规则引用 [Rewards](../rewards.md) 和 [Billing](../../../packages/saas-server/src/modules/billing/catalog/README.md)，不在玩法页再维护一套实现。
