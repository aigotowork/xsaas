---
schema: document
status: active
description: Promotion奖励、有限周期承诺与现有Billing资产的可信履约。
---

# 奖励与有限周期礼包

> [文档地图](../README.md) · [领域入口](README.md)

Promotion 固定资格、受益目标、包版本、数量和发放时刻；Billing 创建实际 Grant、积分批次和履约回执。自动奖励使用真实 `promotion` 来源及 `system:promotion` 执行者，不需要工作人员身份、Stripe 付款或另一套钱包。

原生入口：[规划](../../packages/saas-server/src/modules/promotion/rewards/planning.ts)、[Reward服务合同](../../packages/saas-server/src/modules/promotion/rewards/contracts.ts)、[服务](../../packages/saas-server/src/modules/promotion/rewards/service.ts)、[Billing来源合同](../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts)、[累计冲正合同](../../packages/saas-server/src/modules/billing/fulfillment/reversal-contracts.ts)。活动和Enrollment由 [核心模型](../../packages/saas-server/src/modules/promotion/contracts.ts) 与 [onboarding](../../packages/saas-server/src/modules/promotion/onboarding/contracts.ts) 拥有。

## 来源和履约

```mermaid
flowchart LR
  Enrollment[首次验证 / 冻结Enrollment] --> Plan[有限occurrence计划]
  Plan --> Claim[原子资格与全部预算占用]
  Claim --> Reward[每次一个持久Reward]
  Reward --> Source[Billing promotion源回执]
  Source --> Fulfillment[原生Fulfillment / Attempt]
  Fulfillment --> Grant[原生Grant / Bucket]
  Grant --> Ledger[原钱包预占 / 消费 / 冲正]
```

可信服务 `createPromotionRewardsService({ store, billing, assets, now })` 读取已持久化的Reward再调用 `grantFromSource`。调用者只交 `rewardId`，不能覆盖target、包、数量、起点或有效期。Billing全局永久绑定rewardId与原target；grant回执还绑定完整输入和展开后的effect快照。重复调用恢复同一fulfillment、attempt及ledger来源；跨workspace或换参拒绝。Ledger在带条件的D1 batch内检查来源未取消、未hold及fulfillment未取消，因此暂停与取消不会仅靠一次事前读取来防止并发发放。

发放前复用Billing `isPromotionRecipientReady`，固定受益user必须仍是该个人空间的已验证、未封禁owner。实际ledger资金batch再次使用同一个SQL predicate；封禁与发放竞争时整批回滚，临时拒绝不写永久失败grant回执。暂停期间Reward保持pending、每分钟重试，原时刻和到期不移动；unban后迟到的旧批次仍可能已经过期。该规则不把邀请人误当为当前invitee actor，也不撤销已消费或已提交的原资产。

| 接口 | 使用者与结果 |
| --- | --- |
| `fulfill({rewardId})` / `retry({rewardId})` | 可信事实worker或live-admin wrapper；恢复原Reward，不重新选择包或资格 |
| `recover({limit?})` | scheduler；默认最多50条，恢复到期pending/processing及未完成取消/hold |
| `cancel({rewardId})` | 可信取消；先持久取消决定，再永久关闭Billing源并撤销原资产，返回held/consumed是否需要核对 |
| `hold({rewardId})` | 可信核对；永久阻止该来源未发effect，保留已发资产；普通重试不能解除 |
| `reverse({rewardId,originalQuantity,cumulativeRevokeQuantity,evidenceId,requestKey})` | Commerce提供可信退款后的绝对累计数量；服务自己解析原受益目标，返回`succeeded`或`review` |
| `getMine({actor,rewardId})` / `listMine({actor,page?})` | 已认证customer adapter；同时限定actor userId与其个人workspace |
| `list({targetUserId?,campaignId?,page?})` | 仅可信admin wrapper；有界分页与绑定筛选的cursor |

履约状态与资产状态分别保留。`status`是pending/processing/succeeded/blocked/canceled；`displayState`由实际原Grant/Bucket投影为pending/credited/partially_reversed/reversed/expired/blocked/canceled。`expiresAt`是Promotion给出的grant window；`assetExpiresAt`来自Billing实际effect，可能不同。Reward成功不证明余额尚未消费；该投影也不是可花费余额，余额继续使用Billing原查询。sourceId、订单、发起人和内部原因不进入customer摘要。

## 包与数量

`previewGrantFromSource`和实际发放调用同一个 `selectSourceGrant`：

- credit必须是 `eligibility: explicit_grant`、`schedule.kind: payment_once`。
- feature/capacity/period_quota必须使用`grant_window`，不能借用subscription access或paid coverage。
- quantity为正安全整数，逐effect按原recipe展开和校验；数值效果不超过定义的unit maximum。feature仍是集合权益，不因quantity生成多个feature身份。
- credit的after_days、grant_period_end及never沿Catalog计算，再由显式source expiresAt作为上界截断；未提供上界则沿recipe。quota窗口复用Billing原有展开规则。

已有不可变包不修改；换数量重试原rewardId会冲突。计算积分可使用amount为1的纯积分包，把经过整数策略和预算约束的结果设为quantity；Promotion/Commerce负责计算，Billing只履约固定结果。

## 有限周期语义

`planRewardOccurrences`输入claimId、reward、可选schedule、原始anchor和可选exclusive eligibilityEndsAt，一次生成全部计划。core在同一个资格原子写内保存每个Reward、唯一claim+occurrence及全部预算。领取时不会只占首笔预算、以后再争抢未承诺预算。

| 规则 | 当前支持 |
| --- | --- |
| 起点 | 首次验证/可信事实固定的UTC毫秒；Enrollment恢复不使用当前时间重锚 |
| 周期 | day、week、month、year；every为正整数；无schedule时一次 |
| 次数 | 必须有occurrences，最多120；发布校验复用同一个上限 |
| 结束 | 可选endsAfterSeconds从原anchor计算；独立eligibilityEndsAt也是exclusive发行截止；先到者生效 |
| 日/周 | 固定24小时/7天UTC时距，不受DST改变 |
| 月/年 | 复用Billing anchoredBoundary；原始日期在短月截断，下次继续按原始日期，Jan31→Feb末→Mar31，Feb29年周期在下一闰年回Feb29 |
| 延迟 | 每次周期边界加固定delaySeconds；不改变原anchor |
| 每次有效期 | validitySeconds从该次固定startsAt算grant window；credit还沿Catalog expiry计算，截止参与不自动截短资产生命周期 |
| 活动结束 | 阻止新参与；已冻结Enrollment和有限承诺按原条款恢复，不能从当前draft重建 |
| 恢复 | 同一Reward与固定startsAt/expiresAt；到期历史批次保留历史，当前余额不复活；每次worker有界处理，无无限补发循环 |

Enrollment是否接纳、封禁/验证资格和邀请组合由engagement/core决定。`onboarding.getEnrollmentProgress`读取已持久claim/reward，提供planned/succeeded/pending/blocked/canceled/nextStartsAt/endsAt；它不复制规划器或读取可变新版本来估计历史承诺。

## 未自动启用的真实参考包

Catalog新增独立不可变release `promotion-reference-examples` 与 `promotion-reference-onboarding`，无product、sale、自动活动或自动赠送：

| 包版本 | 内容 |
| --- | --- |
| `promotion-reference-credit-unit@1` | 原 `credits@1` 钱包的1积分；explicit_grant、payment_once、after_days=2 |
| `promotion-reference-trial@1` | 原 `reference.operation-access@1` feature；grant_window，时长由Reward有效期固定 |
| `promotion-reference-credit-7d@1` | 原 `credits@1` 钱包的1积分；explicit_grant、payment_once、after_days=7 |
| `promotion-reference-trial-quota@1` | 原operation feature与100 base `reference.monthly-operations@1` quota；grant_window，无credit |

新人每日20积分、共7次、每笔2天有效的实际配置片段：

```json
{
  "key": "newcomer-daily-credits",
  "kind": "onboarding",
  "conditions": { "verifiedOnly": true, "personalOnly": true },
  "reward": {
    "packageRef": { "id": "promotion-reference-credit-unit", "revision": 1 },
    "quantity": 20,
    "budgetUnits": 20,
    "delaySeconds": 0
  },
  "schedule": { "interval": "day", "every": 1, "occurrences": 7, "endsAfterSeconds": 604800 },
  "combinesWithReferral": true
}
```

完整活动仍需运营者配置时间、次数/预算并显式发布。此例每次预算20、全承诺140；参与截止7天，每笔积分寿命2天。新人7天功能试用使用另一条一次性onboarding规则，reward包改为`promotion-reference-trial@1`、quantity=1、validitySeconds=604800，省略schedule；不要把7天试用伪装成付款订阅。预算是活动政策单位，参考值不代表价格或已批准的商业条款。

一次性100积分、7天到期，使用`promotion-reference-credit-7d@1`、quantity=100并省略schedule。需要7天feature+quota试用时使用`promotion-reference-trial-quota@1`、quantity=1、validitySeconds=604800；quota仍以原定义的UTC自然月为周期，跨月试用会覆盖两个自然月窗口，各月上限100，不能描述为整段试用合计100。试用内的固定总量应另定义具有该语义的Catalog能力，不能改写已发布monthly quota。

周/月/年只需换明确interval和有限次数；例如月礼包3次用`{interval:"month",every:1,occurrences:3}`，每笔到期仍由包与grant window分别决定。

## 退款、hold与已消费资产

Commerce根据可信原付款和累计退款计算绝对累计撤销数量。纯credit包支持`reverseFromSource`：按原数量和原effect金额计算每个原bucket的累计目标，仅扣新增目标与该bucket现有可用的交集。并发和乱序通过永久回执、累计状态条件更新、balance/grant/bucket版本和同一D1 batch保证不会二次扣款或扣成负数。不会从其他来源余额补扣，也不发负grant。

held、consumed和过期不足保留原语义并返回unrecovered/requiresReview；同一累计目标不在hold后来释放后偷偷补扣。部分含feature/capacity/quota的包不猜测比例撤销，进入review。全取消复用原生Grant撤销，原预占和已消费事实仍可核对。

若部分退款发生在等待期或尚未完整发放时，Reward先进入blocked，Billing源持久hold阻止未发资产；缺失或不完整原来源返回review。不会只在退款收据上标review、让scheduler随后照发原gross数量。现有实现没有自动解除hold、修改已冻结quantity或创建替代奖励；需要明确核对决议，或完整取消原来源。

## 验证与接线范围

已执行本域定向unit：规划8例、资产投影4例、真实参考包2例；共享grantStatus导出后原entitlements selector两例通过。Billing来源/recipient/history 23例、累计冲正12例通过，具体命令见各自子Task；共51个定向case，无全仓检查。

以下是真实D1测试源码，当前子域未运行：

- [promotion-rewards.test.ts](../../tests/integration/promotion-rewards.test.ts)：8例持久Reward→原生Billing；重复投递、返回丢失、过期补发、有界恢复、取消恢复、customer范围/cursor、部分退款前置hold、封禁/恢复及全退款后乱序部分退款。
- [promotion-billing-source.test.ts](../../tests/integration/promotion-billing-source.test.ts)：15例source参数、真实promotion/system审计、取消/hold/封禁与资金写竞争、关闭Stripe配置后的资产历史。
- [promotion-reversal.test.ts](../../tests/integration/promotion-reversal.test.ts)：7例累计数量、重复/乱序、source隔离、并发与消费/预占核对。

统一scheduler入口、共享schema exports、唯一迁移、现有Billing页面关闭收款时的历史展示、REST schema/sourceKind mapper、最终D1/global checks由总整合拥有。scheduler精确贡献是调用`createApplicationPromotionMaintenance({ now }).recoverRewards()`，保留原 cron 时间与默认 50 条预算，动态导入可保持Worker入口轻量；也可由持久claim/queue只携rewardId调用fulfill。此子域未部署、应用迁移、创建provider对象或运行全局检查。
