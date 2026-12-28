---
schema: document
status: active
description: 每日自然日与滚动间隔打卡的完整活动配置、用户结果、并发重试及异常恢复。
---

# 每日打卡与滚动领取

> [文档地图](../../README.md) · [领域入口](README.md)

例子是“已验证用户在活动期内，每个上海自然日主动领取 20 积分，每笔 7 天有效，最多领取 30 次”。需要每次领取后准确等 24 小时的产品，改用滚动规则。需要不点击就自动发放的产品，使用[有限周期礼包](./recurring-gifts.md)。

**支持状态：已实现；上海跨日D1和calendar/rolling当期浏览器通过，下一期完整UI资产链仍待验。** 服务、selector、已执行证据及未执行边界由 [Check-ins 领域页](../engagement/check-ins.md)维护；本页仅核对配置和操作实例。

验证案例：[PB-CHECKIN-01 日历/滚动与分批到期](../verification/scenarios.md#pb-checkin-01)、[PB-COMBINED-02 同活动签到+兑换](../verification/scenarios.md#pb-combined-02)。主控D1证明上海午夜两笔独立资产与各自2天到期；其合成包不是本页7天参考包。enabled E2E-6证明calendar/rolling当期领取、刷新及next eligibility，没有推进可信时间或领取下一期；完整范围见[验证总览](../verification/README.md)。

## 例一：上海自然日，每日 20 积分

使用已发布的 [promotion-reference-credit-7d@1](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json)，1 包 = 1 积分。以下为完整 `CampaignTerms`，按[通用步骤](./configuration.md)独立创建活动。

```json
{
  "name": "上海自然日打卡，20积分7天有效",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 30000,
    "userClaims": 30,
    "userPeriodClaims": 1,
    "budgetUnits": 600000
  },
  "rules": [
    {
      "key": "daily-check-in",
      "kind": "check_in",
      "conditions": { "verifiedOnly": true, "personalOnly": true },
      "reward": {
        "packageRef": { "id": "promotion-reference-credit-7d", "revision": 1 },
        "quantity": 20,
        "budgetUnits": 20,
        "delaySeconds": 0
      },
      "checkIn": { "kind": "calendar_day", "timeZone": "Asia/Shanghai" },
      "combinesWithReferral": true
    }
  ]
}
```

本例的活动首尾是 UTC 时间，日界线却按 `Asia/Shanghai`。因此本例从上海 11 月 1 日 08:00 开始，到 12 月 1 日 08:00 结束，不能把它宣传为上海 11 月完整自然月。若需要当地月初到月末，运营应把条款起止换算为对应 UTC 毫秒；次数 30 仍是独立上限。固定活动时区不读取个人设置，换时区访问不会多出一份。

`userPeriodClaims:1`、稳定 rule key 和服务端周期身份共同约束领取；活动总次数 30000 与预算 600000 只是上限。它们不保证 1000 人都能领满 30 次；先到的合法参与会占用容量。

## 例二：每次受理后等 24 小时

新建另一个 campaign，复制上例后改名字、稳定 rule key 为 `rolling-check-in`，并用这个完整 `checkIn` 值替换：

```json
{
  "kind": "rolling",
  "intervalSeconds": 86400
}
```

这不是另一个 `schedule`，不要为打卡奖励添加自动周期发放。第一次受理在 10:37，下一次时间就是次日 10:37；发奖重试或延迟到账不会延后这个时间。漏过 3 天只开放下一次，不自动补三份积分。

一个已发布 rule key 的自然日/滚动模式、时区和间隔不能通过改 revision 更换；Core 在发布时检查稳定身份。确实推出另一种玩法时建立明确的新活动/规则，并说明旧活动如何结束，不能用改版重置当天资格。

## 状态查询、领取和用户结果

用户侧完整命令只选活动和规则；actor、now、periodKey、sourceId、requestKey、previousClaimId 由服务端产生：

```json
{
  "campaignId": "replace-with-campaign-id",
  "ruleKey": "daily-check-in"
}
```

原生 [getStatus/claim](../../../packages/saas-server/src/modules/promotion/check-ins/contracts.ts)和授权 [customer service](../../../packages/saas-server/src/modules/promotion/customer/service.ts)复用同一时间规则。状态查询 `ok:true` 仍需读 `eligible` 和 `failure`，不是“查询成功所以一定能领”。真正领取会再次检查身份、窗口、次数和预算。

1. 运营准备包和活动，预览、保存、发布、激活，确认新参与开关。界面源码在 `/admin/promotions`；实际运行支持见 [Surfaces](../surfaces.md)。
2. 已验证用户在 `/dashboard/promotions` 查询活动和可领取状态。个人空间是固定受益者，切换团队不转移奖励。
3. 领取成功后保存原回执，预期出现一笔 20 积分奖励。受理成功尚未到账时展示 pending；积分实际到期看源资产。
4. 再次领取同一天/同等待周期时沿原回执重放。到下一个真实时间边界后，新的调用才代表下一次领取。

| 时间场景 | 自然日 | 滚动 24 小时 |
| --- | --- | --- |
| 上海 23:59 已受理，00:00 再来 | 新日周期，可再次尝试准入 | 仍等待原受理 + 24 小时 |
| 跨夏令时的一天 | 活动固定时区的一个日期；可能 23/25 小时 | 固定 86400 秒，不跟午夜移动 |
| 当天奖励尚未到账 | 当天仍已占用 | 仍从受理时间计时 |
| 一周未访问 | 当天只尝试一份 | 只开放下一份，不补过去间隔 |

## 与其他奖励怎样组合

打卡支持按原始账号注册时间配置 `conditions.registeredAfter` / `registeredBefore`，UTC毫秒区间为 `[下界,上界)`，与自然日/滚动领取周期分别求值。客户认证适配器一次读取当前账号 `createdAt` 随可信Actor供给Core；缺失或无效事实时，有注册条件的新领取返回 `not_eligible`。补充账号事实不改变旧打卡的请求身份或前次Claim，已受理请求仍沿原回执重放。

打卡没有购买商品上下文，新revision不接受通用 `conditions.productRefs`。后台保留旧列表供管理员显式移除，不因切换玩法静默清空；旧revision保持原条款和缺事实拒绝行为。注册区间控件始终保留，不能用禁用注册条件来规避事实供给。本条件修复已通过真实builder/Core定向unit及PB-COMBINED-02的Client/D1回归；本轮未重复打卡浏览器流程，具体范围见[本轮Task](../../../.controller/promotion/verification/repairs/condition-facts.md)。

默认礼包、邀请、兑换与打卡可以并存，但最好各自独立 campaign；Core 的个人/周期上限是 campaign 共享，不能把同活动的两条签到规则都视为各有一份 `userPeriodClaims:1`。本例的 `combinesWithReferral` 不会让每次签到顺带生成一笔邀请奖励。

更换奖励包或数量发布新revision，不重置同一天领取；已受理Reward保留原版本和到期。usage跨revision和玩法累计，旧Enrollment仍按其旧revision limits准入；把新上限降低不是全活动统一硬上限，见[统一架构](../architecture.md#结构性发现与处置方向)。现金折扣名额在provider前准入时占用，不是成交数，不能用打卡次数或已付订单数反推。

## 异常与恢复

| 情况 | 处理 |
| --- | --- |
| 两台设备同时点最后一份 | 以 Core 持久结果为准；预览不预留。实际并发保证需 D1 测试，不由页面按钮禁用证明 |
| 请求成功但页面超时 | 重查状态/原 Claim；同周期重试恢复原回执，不自行换周期 |
| `nextEligibleAt:null` | 只表示没有已知的时间等待；仍可能预算不足或无资格，结合 `eligible/failure` 判断 |
| Reward pending/blocked | 原 Claim 已占用次数；修复后 retry 原 rewardId，不清空上次领取时间 |
| 活动暂停、开关关闭、积分过期 | 分别是新准入、环境配置与资产生命周期，保留历史读取和已承诺奖励恢复 |
| 数据库读取异常 | 展示失败并重试查询；不能当成“从未领取”继续发奖 |
| 运营想加连签加倍/补签 | 现有契约只有自然日和滚动两种，不包含 streak 倍率、补签票或排行榜；属于目标能力 |

真实拒绝码、滚动前次 Claim 的原子检查、时区边界与现有定向证据见 [领域服务说明](../engagement/check-ins.md)。积分消费、到期由 Billing 拥有。
