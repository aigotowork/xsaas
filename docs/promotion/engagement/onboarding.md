---
schema: document
status: active
description: 新账号归因、独立新人礼包、有限周期参与与打卡的真实实现和恢复边界。
links:
  - auth.md
  - check-ins.md
  - ../rewards.md
  - ../../../.controller/promotion/tasks/engagement.md
---

# 新人、邀请与打卡

> [文档地图](../../README.md)

本域源码已实现真实注册/验证接入、持久归因、独立新人礼包参与、有限周期准入与打卡。当前证据是定向 unit 和实际 SQLite 条件写；真实 workerd D1、浏览器、Billing 完整到账和共享装配仍等待总整合窗口。默认部署开关 `FEATURE_PROMOTION_ADMISSIONS_ENABLED=false`；目录参考包和下列示例均不会自行上架、激活或赠送。

## 原生服务与职责

| 能力 | 真实入口 | 权威事实 |
| --- | --- | --- |
| 邀请码、邀请汇总及脱敏分页 | [referrals/contracts.ts](../../../packages/saas-server/src/modules/promotion/referrals/contracts.ts)、[service.ts](../../../packages/saas-server/src/modules/promotion/referrals/service.ts) 的 `createPromotionReferralsService({ repo, now, newId })` | 每用户唯一稳定邀请码、注册时固定的归因 |
| 注册及首次验证 | [application accounts.ts](../../../packages/saas-server/src/composition/promotion/accounts.ts)、[native Repo](../../../packages/saas-server/src/modules/promotion/repository/accounts/native-contracts.ts) | `createApplicationPromotionAccountFacts` 提供 Auth 同 session/batch 的事实语句，Auth 保有 user 写入 |
| 新人及邀请参与、恢复、进度 | [onboarding/contracts.ts](../../../packages/saas-server/src/modules/promotion/onboarding/contracts.ts)、[service.ts](../../../packages/saas-server/src/modules/promotion/onboarding/service.ts) 的 `createPromotionOnboardingService({ repo, claims, ensureWorkspace, now })` | 固定 Enrollment → 原 Core Claim → 持久 Reward occurrence |
| 自然日/滚动打卡 | [check-ins/contracts.ts](../../../packages/saas-server/src/modules/promotion/check-ins/contracts.ts)、[service.ts](../../../packages/saas-server/src/modules/promotion/check-ins/service.ts) | Core Claim 去重与原子限制；详见 [打卡玩法](check-ins.md) |

```mermaid
sequenceDiagram
  participant Browser as 注册 / OAuth
  participant Auth as Auth 适配器
  participant D1 as D1 持久事实
  participant Engagement as Onboarding
  participant Core as Core Claims
  participant Billing as Rewards / Billing
  Browser->>Auth: 新账号与候选邀请码
  Auth->>D1: 一个 batch：user + registration（无邀请也记录）
  Auth->>D1: 一个 batch：首次验证 + 当时活动版本快照
  Auth-->>Engagement: 可丢失的唤醒
  Engagement->>D1: 读取注册事实 / 保证个人空间 / 固定 Enrollment
  Engagement->>Core: 固定 enrollmentId / 原 source / 原 requestKey
  Core->>D1: 一个条件 batch：Claim + 全部有限 Reward + 预算
  Billing->>D1: 扫描已受理 Reward
  Billing->>Billing: 原来源幂等履约 / 原 startsAt 到期
  Note over Engagement,D1: recover 有限扫描未处理的持久事实，重复上述原路径
```

Auth/Workspace 拥有可信新建、验证和个人空间；Engagement 不从 Analytics 成功事件、日志、前端页面或登录次数推导资格。Core 拥有资格和预算的原子受理，Rewards/Billing 拥有实际资产、到期和冲正。队列/后台唤醒用于加速，持久扫描负责恢复。

## 注册归因与首次验证

分享链接为本地化 `/r/[code]`，会捕获第一个有效链接并跳转本地化 `/sign-up`。Cookie 仅存随机 opaque token，服务端 hash-key KV 记录包含候选码和捕获时间，Cookie 与 KV 均为 30 天 TTL。密码请求的可选 `referralCode` 显式值优先，错误显式值不回退到链接；这是原生输入能力，注册表单是否展示填写栏由界面实现决定。社交 OAuth 跳转保留相同根路径候选 Cookie。

候选不代表归因。注册批处理重新核验邀请码未撤销、邀请人已验证且未封禁、目标确属其个人空间。用户与有/无邀请码的 registration 一起提交；后续登录、链接或 Cookie 变化不能补绑或改绑。详情见 [Auth/Referrals](auth.md)。

| 入口 | 新账号事实 | 首次礼包触发 |
| --- | --- | --- |
| 密码注册 | BetterAuth 原子创建未验证 user + registration | 首次有效邮箱验证 |
| Passkey 登记 | 已有账号的凭据 enrollment | 不新增注册或验证事实 |
| Google/GitHub/OIDC 新注册 | BetterAuth adapter 原子创建 user + registration | 可信已验证邮箱同 batch 固定首次验证，否则等待邮箱验证 |
| 已有 Google 登录、已有账号绑定 | 不新增 registration、不补归因 | 已验证用户不触发；本功能创建的未验证新账号可用可信 Google 身份完成原首次验证 |
| 重复验证、登录、session refresh | 不新增事实、不改锚点 | 原 Claim 回执，不新增奖励 |

升级前的已有账号不会补造“新注册”事实。首次验证 batch 在 `registration.verifiedAt IS NULL` 时固定原 UTC 毫秒锚点及当时 active、已发布、窗口内的 onboarding/referral_registration/referral_payment 规则快照。先读取部署新参与开关：关闭时仍保存验证事实，但快照固定为 `[]`，以后打开开关不补造该次新用户资格。重复验证不改时间和快照，即使活动已暂停或发布新版本。

## 默认包与邀请包怎样组合

[selectOnboardingOffers](../../../packages/saas-server/src/modules/promotion/onboarding/policy.ts) 是首轮处理和恢复共用的纯选择器，注册/商品条件复用 Core 原生谓词。没有邀请码的新用户同样选择 onboarding 默认包，邀请包不承担默认包的兜底责任。注册时间条件采用 `[registeredAfter, registeredBefore)`，活动获客窗口采用 `[startsAt, endsAt)`。默认/邀请注册奖励不能猜测商品身份；邀请付费的商品条件则延后由真实付款事实判断，不会因此丢弃注册时应固定的付款参与条款。

默认包优先：有邀请且存在默认包时，默认包规则和拟叠加的邀请规则都需 `combinesWithReferral:true` 才同享；任一默认包不允许叠加，保留默认包并排除邀请奖励。仅配置邀请活动、没有默认活动时可以单独产生邀请奖励。是否同享不通过删掉归因历史表达，已固定的来源仍保留。

默认包受益人固定为新用户的个人空间；邀请注册/付费条款受益人固定为注册时记录的邀请人个人空间。切换团队不改变目标。Enrollment 唯一性为 `userId + campaignId + ruleKey`，版本号不参与去重。目标、版本、注册 source、首次锚点一经持久化不更新。

Enrollment 保存首次验证时已接纳的参与资格，尚未占用预算。Core 按这份可信快照恢复原版本和原锚点，当前暂停、结束或关闭开关不重新拒绝既有资格；新验证则受当时的开关和活动状态限制。只有 Core 条件 batch 成功写入 Claim 和整个有限奖励序列后，才形成已预留预算的奖励承诺。预算失败有明确 `rejectionCode`；不能把存在 Enrollment 显示成已经发奖。同键 Claim 重放沿原持久结果，不再占用名额或预算。

## 可用示例：100 积分七天有效，加七天功能与额度试用

以下原生 `CampaignTerms` 引用已存在的只读 Catalog 版本。创建草稿后仍需后台校验、发布和启用。一个活动内两个规则各占一次 Claim，因此每用户/周期上限均为 2；Core 的这些上限是活动级，规则之间共享，不能把它们都设成 1 再期待两个包同时成功。

```ts
const newcomer = {
  name: "新人七天体验示例",
  startsAt: Date.parse("2026-11-01T00:00:00Z"),
  endsAt: Date.parse("2026-12-01T00:00:00Z"),
  limits: { campaignClaims: 2000, userClaims: 2, userPeriodClaims: 2, budgetUnits: 200000 },
  rules: [
    {
      key: "welcome-credits",
      kind: "onboarding",
      conditions: { verifiedOnly: true, personalOnly: true },
      combinesWithReferral: true,
      reward: {
        packageRef: { id: "promotion-reference-credit-7d", revision: 1 },
        quantity: 100, budgetUnits: 100, delaySeconds: 0, validitySeconds: 604800,
      },
    },
    {
      key: "welcome-trial",
      kind: "onboarding",
      conditions: { verifiedOnly: true, personalOnly: true },
      combinesWithReferral: true,
      reward: {
        packageRef: { id: "promotion-reference-trial-quota", revision: 1 },
        quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 604800,
      },
    },
  ],
} satisfies import("@xsaas/saas-server/modules/promotion/contracts.ts").CampaignTerms;
```

[7 天积分单位包](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json) 的每份是 1 积分，`quantity:100` 为 100 积分；每笔从原 startsAt 起 168 小时到期。[试用包](../../../apps/starter/catalog/packages/promotion-reference-trial-quota/1.json) 给操作功能和每月 100 次基础额度，窗口为原 startsAt 起七天。额度仍按 Catalog 的 UTC 月窗口重置：七天试用跨月会覆盖两个各自 100 次的月额度窗口，它不是“整段七天累计仅 100 次”的另一种规则。奖励预算单位是运营预留成本，不等于钱包余额。

## 可用示例：连续七次每日 20 积分

独立创建一个 onboarding 活动，用一个规则承载整个有限序列：

```ts
const rule = {
  key: "welcome-seven-occurrences",
  kind: "onboarding",
  conditions: { verifiedOnly: true, personalOnly: true },
  combinesWithReferral: true,
  reward: {
    packageRef: { id: "promotion-reference-credit-unit", revision: 1 },
    quantity: 20, budgetUnits: 20, delaySeconds: 0, validitySeconds: 172800,
  },
  schedule: { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 604800 },
} satisfies import("@xsaas/saas-server/modules/promotion/contracts.ts").PromotionRule;
```

活动 limits 可采用 `campaignClaims:1000, userClaims:1, userPeriodClaims:1, budgetUnits:140000`：一次 Claim 原子预留七笔总计 140 成本单位，未来 occurrence 不再占一次新参与。这里每份 [原两天到期单位包](../../../apps/starter/catalog/packages/promotion-reference-credit-unit/1.json) 是 1 积分，每笔 20 积分独立两天有效；没有引用七天包又把文案说成两天。

| 固定字段 | 实际语义 |
| --- | --- |
| `startsAt` | 首次验证时间，空间修复、重新验证和恢复不移动起点 |
| `schedule.interval` / `every` | UTC day/week/month/year；日为 24 小时，周为 7 天，月/年沿原日锚定并截断短月 |
| `occurrences` | 必填有限次数，最多 120；没有无限 recurring |
| `endsAfterSeconds` | 可选的 occurrence 起始截止，排他；和次数取较早结束，不把活动获客结束等同既有赠送承诺结束 |
| `reward.delaySeconds` | 每笔相对于原 occurrence 边界的延迟 |
| `reward.validitySeconds` | 每笔授权窗口；Catalog 的积分 expiry 仍是独立、不可变的资产规则 |

周/月示例只需将 schedule 改为 `{interval:"week",every:1,occurrences:4}` 或 `{interval:"month",every:1,occurrences:3}`。月末采用原锚点：1 月 31 日、2 月末、3 月 31 日，不从 2 月末重新计算成 3 月 28 日。受理时一次写出所有稳定 occurrence，具体 planner 和 Billing 来源见 [Rewards](../rewards.md)。

错过周期按原计划补处理，最多处理已受理的有限序列，不从恢复时刻补发新的完整有效期。例如第六天恢复上例，早期已超过两天有效期的历史积分不会复活；按 Rewards/Billing 原始 startsAt 和 Catalog expiry 处理，只有恢复时仍在原有效期内的部分可用，且保留原到期时间。每笔均为可信 `explicit_grant`，不创建付款或付费订阅。

## 邀请付费的独立期限

`referral_payment` 不在注册时发奖励，而是固定邀请参与条款。必填 `referralPayment.paymentWindowSeconds` 为正整数、最多 366 天。Enrollment 保存 `paymentsUntil = firstVerifiedAt + paymentWindowSeconds × 1000`，付款采用 `[startsAt,paymentsUntil)`；这与 campaign.endsAt 的停止接纳新用户时间独立。活动 11 月末停止新邀请，不会据此把已参与人的 90 天付款资格截成 11 月末。

`getReferralPaymentEnrollments({buyerUserId})` 只给可信 Commerce：返回原 registeredAt、固定 buyerWorkspaceId、目标、版本、完整原规则及持久 paymentsUntil。付款时的注册时间条件沿原注册事实，不用当时的当前时间。Provider 账号/模式和可信付款金额由 Commerce 绑定和证明，本域不从浏览器猜测。当前投影不虚构未保存的 publishedAt。前 N 单、退款和实际奖励见 Commerce 对应玩法。

## 恢复、查询与待整合事项

`processVerifiedAccount({userId})` 仅供可信 Auth/内部调用；`recover({limit:20})` 默认扫描 20、上限 100 个已验证且未处理 registration。按最早 lastAttemptAt 再注册顺序公平扫描，暂停中的旧活动不会永远遮挡后面的新用户。每个用户写操作顺序执行，单人失败不阻断其余用户。

| 失败/重复 | 实际处理 |
| --- | --- |
| 注册批处理中途 SQL 失败 | user 和 registration 一并回滚 |
| 注册返回或 Analytics 投递失败 | 注册事实已经持久；不依赖统计回调建立归因 |
| 验证回调丢失、个人空间暂不可用 | snapshot/锚点保留；恢复保证个人空间后继续原 Enrollment |
| 已提交 Claim，但客户端/处理完成返回丢失 | 原 enrollment requestKey 重放；不生成第二套 Reward |
| 验证后活动暂停/结束或关闭新参与开关 | 已有 snapshot/Enrollment 按原资格恢复；不重新选择当前活动，不因新开关丢弃既有资格 |
| not_ready 等暂不可用 | 保留未完成事实；恢复仍用原版本/原锚点，不选择当前新活动 |
| budget_exhausted/limit_reached 等永久拒绝 | 保存 enrollment.rejectionCode，结束自动准入，不重建资格绕限 |
| 已受理奖励后活动结束/关闭开关 | 原 Claim 回执与既有 Rewards 恢复保留，资产履约不依赖 Stripe 收款开关 |

`listMyProgress({actor})` 一次读取自己的 onboarding Enrollment，再以每批 4 个读取 Core 原回执；进度统计来自已持久化 Reward，不复制 planner，不把累计奖励当可用余额。单条 `getEnrollmentProgress` 校验 actor.userId；未受理计划数为 0。`endsAt` 是原 Reward 授权窗口汇总，实际积分到期和冲正状态读 Rewards/Billing。邀请人只看到脱敏名称与注册/验证时间，不得到被邀请人的 email、userId、购买内容和支付失败原因。

总整合负责唯一 schema export/migration、共享 scheduler、root facade、页面/API/MCP 注册及权限/i18n。scheduler 从 `createApplicationPromotionMaintenance({ now })` 注入三个独立 callback：`recoverOnboarding`、`recoverRewards`、`recoverReferralPayments`，共用原 cron instant，保留 20 个账号、50 笔奖励、5 个买家的预算；待统一执行验证，不能共享 Analytics/Commerce 的处理位置。

定向 unit：onboarding policy 9、service/recovery 10，命令 `pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/onboarding/policy.test.ts packages/saas-server/src/modules/promotion/onboarding/service.test.ts`。另有 Auth/referrals 实际 SQLite 与 cookie/KV unit、check-ins 38 个 unit，详见各子页。已写但未运行 [真实 D1 engagement](../../../tests/integration/promotion-engagement.test.ts)、[D1 referrals](../../../tests/integration/promotion-referrals.test.ts)、[浏览器分享注册](../../../apps/starter/tests/e2e/promotion-referrals.test.ts)；这些是待执行源码，不是通过证据。未运行全局 lint/typecheck/unit/build/integration/E2E/fallow，未生成/应用迁移、部署或提交。
