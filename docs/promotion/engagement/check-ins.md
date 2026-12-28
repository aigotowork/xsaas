---
schema: document
status: active
description: 固定时区自然日和滚动间隔打卡的原生服务、玩法配置、并发边界与定向证据。
links: [../../src/lib/promotion/check-ins/contracts.ts, ../../src/lib/promotion/check-ins/service.ts, ../../../.controller/promotion/tasks/engagement-check-ins.md]
---

# 打卡奖励

> [文档地图](../../README.md) · [领域入口](README.md)

打卡是用户主动发起的一次受理。Check-ins 负责选择周期与稳定领取身份；Core 负责持久 Claim、限额、预算和 Reward；Rewards/Billing 负责原奖励的履约与恢复。受理时间 `claim.createdAt` 决定滚动间隔，到账成功时间不决定领取资格。

已实现本域 factory、周期选择器及定向 unit。真实 D1 并发、共享装配、页面/API 路径和积分到期行为需要总整合验收；本页不代表已部署或完整用户路径已通过。

## 原生入口与依赖

- [contracts.ts](../../../packages/saas-server/src/modules/promotion/check-ins/contracts.ts)：`PromotionCheckInsService.getStatus/claim`，`CheckInStatus.failure` 为可翻译的稳定拒绝码。
- [service.ts](../../../packages/saas-server/src/modules/promotion/check-ins/service.ts)：`createPromotionCheckInsService({ campaigns, claims, now? })`，只依赖 Core 的原生服务。
- [period.ts](../../../packages/saas-server/src/modules/promotion/check-ins/period.ts)：`selectCheckInPeriod`，预览和写入共用的纯周期选择器。
- [Core contracts](../../../packages/saas-server/src/modules/promotion/contracts.ts)：`getRevision`、`getLatestForRule`、`preview`、`claim` 及 `previousClaimId`。

```mermaid
flowchart LR
  Adapter[可信身份适配器] --> CheckIns[Check-ins getStatus / claim]
  CheckIns --> Period[共享纯周期选择器]
  CheckIns --> Campaigns[Core 已发布版本]
  CheckIns --> Claims[Core 最近回执 / 预览 / 原子领取]
  Claims --> Rewards[持久 Reward 与履约恢复]
```

以上是同进程调用。适配器从会话取得 actor，并证明其个人工作空间；浏览器/API 只提交 `campaignId`、`ruleKey`。`actor`、`now`、`periodKey`、`sourceId`、`requestKey`、`previousClaimId` 都由服务端产生。时间单位统一为 UTC 毫秒，规则间隔为整数秒。

共享装配提供 Core 的 `campaigns`、`claims` 后，可直接调用：

```ts
import { createPromotionCheckInsService } from "@xsaas/saas-server/modules/promotion/check-ins/service.ts";

const checkIns = createPromotionCheckInsService({ campaigns, claims });
const status = await checkIns.getStatus({ actor, campaignId, ruleKey: "daily-check-in" });
const receipt = await checkIns.claim({ actor, campaignId, ruleKey: "daily-check-in" });
```

`status.ok` 表示取得有效状态，仍需读取 `value.eligible`、`failure`；`claim.ok` 表示已持久受理或重放原回执，实际到账看 `value.rewards[*].status`。依赖异常原样抛出，不能当作“无历史领取”继续发放。

## 周期与幂等

| 规则 | 身份与准入 | 下一次可领取 |
| --- | --- | --- |
| `calendar_day` | 固定 IANA 时区的 `day:YYYY-MM-DD`，同一 campaign/rule/user/period 一次 | 当地日期切换的真实瞬间；不是当前时间加 24 小时 |
| `rolling` 首次 | `rolling:first`，无前次 Claim，`previousClaimId: null` | 受理时间加 `intervalSeconds × 1000` |
| `rolling` 后续 | `rolling:<前次 claimId>`；Core 必须同时验证当前最近 Claim 和间隔 | 从本次受理重新起算；错过多个间隔只开放下一次，不补发 |

所有键都排除 campaign revision。源和请求键用既有 `hashToken` 对 `[campaignId, ruleKey, userId, periodKey]` 做固定长度编码，加 `check-in:` 前缀，以满足 Core 的 255 字符界限。Core 的业务唯一键另行固定 campaign/rule/user/period，不依赖奖励版本。

等待期间 `getStatus` 返回 `eligible:false`、原周期、`currentClaim` 和 `nextEligibleAt`；再次 `claim` 沿原 source/request/target/previousClaimId 重放。滚动的前次身份从持久 period 还原，避免重试把原命令参数改成当前 Claim。到达边界后产生下一周期，`currentClaim:null`，`lastClaimAt` 仍保留上一笔受理时间。调用方在间隔结束后再次调用属于新的领取意图；查询指定历史 Claim 使用 Core 的历史接口。

时区和口径属于发布规则，不读取用户资料时区。Core 发布检查必须禁止同一稳定 ruleKey 在版本间改变 kind、日历/滚动模式、时区或 interval；改奖励包、数量仍不能重领当前周期。确需新资格应显式创建新规则或新活动。

## 可用配置示例

下面是原生 `CampaignTerms` 形状，采用一个活动承载一个打卡玩法，可交给 Core 创建草稿。示例不会自行发布、启用、发奖或创建 Stripe 对象。后台选择已发布的固定包版本，再预览和发布活动；具体页面操作由 Surfaces 提供。

```ts
const terms = {
  name: "自然日打卡示例",
  startsAt: Date.parse("2026-11-01T00:00:00+08:00"),
  endsAt: Date.parse("2026-12-01T00:00:00+08:00"),
  limits: {
    campaignClaims: 1000,
    userClaims: 30,
    userPeriodClaims: 1,
    budgetUnits: 1000,
  },
  rules: [{
    key: "daily-check-in",
    kind: "check_in",
    conditions: { verifiedOnly: true, personalOnly: true },
    checkIn: { kind: "calendar_day", timeZone: "Asia/Shanghai" },
    reward: {
      packageRef: { id: "reference-operations-entitlements", revision: 1 },
      quantity: 1,
      budgetUnits: 1,
      delaySeconds: 0,
      validitySeconds: 7 * 24 * 60 * 60,
    },
    combinesWithReferral: false,
  }],
} satisfies import("@xsaas/saas-server/modules/promotion/contracts.ts").CampaignTerms;
```

`budgetUnits` 是活动预留成本单位，不是积分数量。例中的 [参考包](../../../apps/starter/catalog/packages/reference-operations-entitlements/1.json) 是实际存在、默认不上架的本地参考定义：功能/额度采用本例 7 天授予窗口，100 积分独立按包定义 30 天到期；fork 可替换或删除，发布前必须验证包可用。它不是“20 积分、7 天有效”包。该包含周期额度，必须提供有限的 `validitySeconds` 才能通过 Catalog 校验。

若业务需要每次 20 积分、各自 7×24 小时到期，应在 Catalog 发布对应固定包版本，使用它的真实 `packageRef`；单笔积分批次的到期语义由 Catalog/Billing 定义。本规则的 `reward.validitySeconds` 是授予窗口（grant window），它影响 `grant_window` 权益及 `grant_period_end` 型积分；`after_days` 型积分仍采用包内固定天数，不能统一当作积分到期配置。Check-ins 不修改 Billing 包和资产规则。

另建活动时把 `checkIn` 改为 `{ kind: "rolling", intervalSeconds: 86400 }`，即可每次受理后等待 24 小时；沿用已经发布的日历规则 key 改模式会被拒绝。`combinesWithReferral` 描述新人/邀请策略，打卡本身不产生邀请归因，也不提供限额隔离。

Core 当前 [usageQuery](../../../packages/saas-server/src/modules/promotion/claims/service.ts) 按活动汇总：`campaignClaims`、`budgetUnits` 覆盖活动下全部规则；`userClaims` 覆盖该用户在活动下全部规则；`userPeriodClaims` 覆盖同一活动、同一用户、同一 `periodKey` 的全部规则，均跨 revision，不按 ruleKey 分开。同活动两个日历规则产生相同 `day:YYYY-MM-DD` 时，共享 `userPeriodClaims`；设为 1 后领取其中一个就会占用另一个的周期名额。独立名额的玩法应分别建活动。本例只有一个规则；稳定 ruleKey 仍参与领取去重身份，不能把去重范围理解成限额范围。

## 预期行为与恢复

| 情况 | 返回/恢复 |
| --- | --- |
| 上海 11 月 1 日 23:59 已领，11 月 2 日 00:00 再领 | 日历模式进入下一周期，是否成功仍由 Core 预算和身份决定 |
| 纽约春季换时/秋季换时 | 当天分别可为 23/25 小时；重复的小时不产生第二次资格 |
| 11 月 1 日 10:37 受理滚动 24 小时规则 | 11 月 2 日 10:37 开放；之前重试返回同一回执 |
| Reward 等待、阻塞或响应丢失 | Claim 仍已占用；恢复原 Reward，不创建新奖励、不刷新到期时间 |
| 两个请求读到相同前次 Claim | Core 在同一个 D1 条件写链中验证前次身份和间隔，只有一个新 Claim；同请求重放可返回原回执 |
| 原子准入因竞争失败 | 返回 Core 拒绝码，服务不自动换周期或请求键重试 |
| 未验证、暂停、预算耗尽或关闭新参与 | `eligible:false` 和 Core 稳定失败码；原回执仍可查询，历史与已承诺奖励恢复沿 Core/Rewards |
| 活动或打卡规则不存在 | `ok:false/not_found`；不尝试领取 |

纯选择器只判断时间，不替代持久并发约束。最近 Claim 查询必须按 campaignId/ruleKey/actorUserId 跨 revision；滚动写入必须将 `(latestClaimId == previousClaimId) && (latest.createdAt + interval <= now)` 与 Claim/Reward/次数预算置于同一 D1 原子批处理。零行准入不得产生 Reward 或用量。该 Core 边界已和 `zipune` 对齐。

## 验证证据与整合边界

定向执行：

```sh
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/check-ins/period.test.ts packages/saas-server/src/modules/promotion/check-ins/service.test.ts
```

[period.test.ts](../../../packages/saas-server/src/modules/promotion/check-ins/period.test.ts) 覆盖固定时区、UTC 日期交界、23/25 小时日、半小时 DST、午夜缺失、重复小时、滚动精确边界、错过间隔、跨版本及非法时间参数。[service.test.ts](../../../packages/saas-server/src/modules/promotion/check-ins/service.test.ts) 覆盖预览/写入周期一致、个人目标与重放目标固定、滚动前次身份重放、跨版本去重键、长 ID、未履约不延迟滚动资格、禁用时回执保留、Core 拒绝与依赖异常。具体最终通过数量记录于 [Task](../../../.controller/promotion/tasks/engagement-check-ins.md)。

未执行全局 lint/typecheck/unit、integration、build、E2E 或 fallow；未生成/应用迁移。并发测试不能由这里的 fake Core 单元测试证明。Core 负责实际 D1 条件链与定向并发测试，父级/总整合负责共享 facade/flags、Surfaces/API、真实包到账与有效期以及最终协调窗口验收。


新增跨域验收源码：[promotion-check-ins.test.ts](../../../tests/integration/promotion-check-ins.test.ts) 从上海23:59:59.999到00:00:00.000调用真实Check-ins/Core/Rewards/Billing：两份独立资产按各自原受理时间到期，余额40→20→0，过期消费被拒、重试不复活，逐Bucket核对原窗口和账本守恒。该源码尚未在本域运行；实际D1结果由总控记录。到期判定采用原资产expiresAt与有效余额；只读余额不承诺把原始Bucket.available自动迁移为expired。
