---
schema: document
status: active
description: 权益兑换码的活动、批次、用户兑换、停止分发及原请求恢复操作实例。
---

# 权益兑换码：渠道礼包与一次性领取

> [文档地图](../../README.md) · [领域入口](README.md)

例子是给合作渠道 50 个一次性权益码，每个可让一个已验证用户在个人空间获得 100 积分，积分 7 天有效。权益码直接换包，不参与 Stripe 结账，也不能替代邀请码。

**支持状态：已实现；Core D1竞争、生成Client及代表性完整兑换UI链已通过。** [Codes 契约](../../../packages/saas-server/src/modules/promotion/codes/contracts.ts)、[服务](../../../packages/saas-server/src/modules/promotion/codes/service.ts)、[输入 schema](../../../packages/saas-server/src/modules/promotion/schemas/code.ts)是实际入口；原子次数与 Reward 由 Core 负责，精确实现边界见 [Codes 领域说明](../core/codes.md)。

验证案例：[PB-REDEEM-01 兑换与重放](../verification/scenarios.md#pb-redeem-01)、[PB-COMBINED-02 同活动签到+兑换](../verification/scenarios.md#pb-combined-02)。生成SDK→真实API→D1/Billing已通过；enabled E2E-6另完成后台创建/发布/发码、客户丢回复后的原key重放及原Claim/Reward/Fulfillment/Grant/Bucket/Ledger核对。该fixture不代替本页50码×100积分配方或全部并发/异key组合；历史失败和精确接受范围见[验证总览](../verification/README.md)。

## 先创建兑换活动

以下为完整 `CampaignTerms`。引用真实 [7 天单位包](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json)，每次 100 包。沿[准备发布步骤](./configuration.md)保存、发布和激活。

```json
{
  "name": "合作渠道50份100积分礼包",
  "startsAt": 1793491200000,
  "endsAt": 1796083200000,
  "limits": {
    "campaignClaims": 50,
    "userClaims": 1,
    "userPeriodClaims": 1,
    "budgetUnits": 5000
  },
  "rules": [
    {
      "key": "partner-credit",
      "kind": "redeem_package",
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

运营需要“此批在整个有效期始终换同一个包版本”时，为这批建立专用活动并保持已发布规则的奖励不变。**当前 Code/Batch 只保存 campaignId 和 ruleKey，不固定 revision**；尚未兑换的码按兑换时当前已发布规则受理。修改同一规则的包/quantity 会影响未用码；已经受理的 Claim/Reward 才固定原版本。不要把“包是不可变版本”误读成“码在生成时已经固定活动版本”。

可用 `conditions.registeredAfter` / `registeredBefore` 限制原始账号注册时间，UTC毫秒区间为 `[下界,上界)`。客户认证适配器从当前账号读取 `createdAt`，Code将可信Actor交给Core求值；不是首次兑换时间，也不接受用户填写。缺失或无效注册事实时，有注册条件的新领取返回 `not_eligible`。该补充事实不改变既有兑换请求身份，原Claim仍能重放。

兑换动作没有购买商品上下文，新revision不得带通用 `conditions.productRefs`。后台不提供新增控件；已有不支持的商品列表保留可见，须显式移除后才能发布。历史revision不修改，原运行时仍拒绝缺少商品事实的新兑换；修正草稿并发布新版本后，未使用码按当前条款尝试。Checkout通用商品条件、邀请付款专用 `referralPayment.productRefs` 各保留自己的含义。本条件修复已在独立副本通过定向unit、真实Client/D1与PB-REDEEM-01浏览器回归；具体范围和整体检查限制见[本轮Task](../../../.controller/promotion/verification/repairs/condition-facts.md)。

## 再生成批次

将 `campaignId` 替换为上一步返回的真实值。下面是完整 `CreatePromotionCodeBatchInput`，不是 campaign 条款。后台源码 `/admin/promotions` 的兑换码区域通过同一命令生成，界面验证范围见 [Surfaces](../surfaces.md)。

```json
{
  "requestKey": "channel-issuance-202611-0001",
  "campaignId": "replace-with-campaign-id",
  "ruleKey": "partner-credit",
  "label": "2026年11月合作渠道",
  "count": 50,
  "batchMaximumClaims": 50,
  "maximumClaims": 1,
  "maximumUserClaims": 1,
  "startsAt": 1793491200000,
  "endsAt": 1796083200000
}
```

| 字段 | 本例意义 |
| --- | --- |
| `requestKey` | 发码前保存的稳定键；同staff账号同键恢复，区分大小写、不清理空白 |
| `count:50` | 生成 50 个随机码，单次生成上限 100 个 |
| `batchMaximumClaims:50` | 整批所有码最多成功受理 50 次，持久批次中称 `maximumClaims` |
| `maximumClaims:1` | 每一个码总共受理一次 |
| `maximumUserClaims:1` | 同一个人使用同一码一次 |
| campaign `userClaims:1` | 即使拿到同活动的另一枚码，每人仍最多兑换一次 |
| 时间窗口 | UTC 毫秒，结束不包含，必须落在已发布活动窗口内 |

批次和全部码在一次D1 batch内保存。发码前保存完整body和必填requestKey；原生调用为createBatch({actorUserId: trustedStaffUserId, command: body})，后台/API只接受body，staff身份由认证供给。同安装、同staff、同键和同规范化参数重放取回原批次及全部原码的当前停用标记，不重置次数或有效期。发码和客户兑换使用各自独立请求身份。

回复未知时，在原staff身份下显式重放原body/key，或用listBatches({issuance:{actorUserId,requestKey}})精确读取，再按batchId取全部原码。机器Client用adminListPromotionCodeBatches的query.requestKey；精确模式不得带cursor，最多返回一批、nextCursor=null。空读不证明原命令不存在，不能换键再生成。

精确原生前置拒绝后，可以沿同一key显式纠错，保存原body和最新更正；旧在途提案仍可能提交。已提交同键变参返回request_conflict，按实际原收据和参数差异处理；收据不完整返回not_ready，不发替代批次。只有核对完整原批次后，显式开始另一发码意图才使用新键。后台的同标签页保存、纠错与恢复流程见[Surfaces](../surfaces.md#d4发码恢复的有限状态与证据)。本D4契约已完成私有源码审查，尚待统一迁移、生成Client和真实D1/浏览器执行。生成结果返回真实明文码；文档不提供预置可兑码。

可在已发布活动暂停或未开始时备码。生成成功不代表现在即可兑换，用户兑换仍检查活动、全局新参与开关、码/批次、窗口、身份、各级次数与预算。

## 用户兑换和结果

授权用户适配器的输入只有 `code` 和 `requestKey`；真实 actor 和个人 workspace 由会话/bearer 解析。把下例的 code 换为实际分发的明文码，requestKey 换为这次意图保存的稳定键。

```json
{
  "code": "replace-with-issued-code",
  "requestKey": "channel-redemption-0001"
}
```

源码客户入口为 `/dashboard/promotions` 的兑换区；[customer schema](../../../packages/saas-server/src/modules/promotion/schemas/promotion-customer.ts)拒绝自填目标、包、数量和时间。原生服务另有 `preview({actor,code})`，它不占名额，也不能保证稍后仍有最后一份。

提交成功返回 `replayed` 和原奖励。受理可以先是 pending，用户实际得到的 100 积分及到期要看 Rewards/Billing。第 7 天到期由包决定；兑换码本身在 12 月 1 日不能再用，不会把 11 月 30 日领到的积分自动缩短为 1 天。

大小写保留，只清理首尾空白。不要把码全部转为大写；Stripe 折扣码的规范化规则不适用于权益码。

## 组合和停止

- 欢迎礼包、邀请、打卡可在各自独立 campaign 继续生效；本例兑换没有附加“必须被邀请”条件。`combinesWithReferral` 不是兑换时自动验证邀请的开关。
- 如果把包换为功能试用，需选择 `grant_window` 包并配置真实有限 `reward.validitySeconds`；码的领取窗口不会自动成为功能试用时长。
- 停用单码用 `disableCode({codeId})`，整批用 `disableBatch({batchId})`。批次停用不逐个改每个 code.disabledAt，展示是否可用时必须同时看批次。
- 暂停活动阻止它的新兑换；停用码不删除历史、不释放已受理次数，也不取消既有资产。原请求重放仍应取回原回执。
- 当前没有“撤销停用”或“修改批次参数”的契约。需要新分发条款时正式生成新批次；历史保留用于核对。

## 异常与恢复

| 现象 | 合适动作 |
| --- | --- |
| 生成请求超时 | 原staff+key精确查询并读取全部原码，或显式原body/key重放；空读不授权换键 |
| 发码原生前置拒绝 | 显式沿同key纠错，保留原body+最新更正；核对实际赢家，不能把拒绝当取消 |
| 发码同key变参/收据不完整 | request_conflict/not_ready；恢复原收据，不生成替代批次 |
| 用户提交后响应丢失 | 保持相同 code 和 requestKey 重试，即使之后码到期/停用也读取原受理结果 |
| 同 requestKey 换了另一码 | `request_conflict`；恢复原输入，不改请求键来掩盖意图冲突 |
| 预览可领但提交 `limit_reached` | 最后名额可能已被并发占用；不表示预览曾预留 |
| `not_active/ended` | 查看活动、批次、单码和窗口，检查原请求是否已经成功 |
| 受理后发放失败 | 保留原 Claim 和计数；授权 retry 原 rewardId，不能先释放码再让用户领第二次 |
| 码已发但活动将改包 | 停止修改该专用活动奖励；另建活动或明确告知新条款，不能宣称旧码已锁定原包 |
| 客户说余额少于 100 | 查原来源资产、消费和到期，余额不等于历史发放总额 |

批次/单码最后名额竞争、失败 batch 回滚和停用后重放需要真实 D1 证据；本次文档仅检查示例语法与本地引用。
