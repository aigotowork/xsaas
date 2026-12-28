---
schema: document
status: active
description: 活动草稿、不可变发布、状态与有界配置的实际接口和验证边界。
links: [../README.md, ../../src/lib/promotion/contracts.ts, ../../src/schemas/promotion/campaign.ts]
---

# 活动配置与发布

> [文档地图](../../README.md) · [领域入口](README.md)

活动服务已实现于 [campaigns/index.ts](../../../packages/saas-server/src/modules/promotion/campaigns/index.ts)，原生接口在 [PromotionCampaignsService](../../../packages/saas-server/src/modules/promotion/contracts.ts)，字段和输入约束在 [campaign.ts](../../../packages/saas-server/src/modules/promotion/schemas/campaign.ts)。本模块负责活动配置与发布；账号资格、领取限额和实际发放由 Core Claims、Engagement、Rewards 与 Billing 执行。这里只建立内部服务，页面、API 和整体运行接线由各域与 integration 完成。

## 调用与状态

`createPromotionCampaignsService({ db?, validatePackage?, validateCheckout? })` 返回服务；默认按需获取 `getDB()`，同一实例复用其 D1 session。`validatePackage({ reward })` 是可注入的同步或异步布尔校验，默认复用 Catalog 和 Billing 的 `selectSourceGrant`。`validateCheckout({ campaignId, revision, rule, now })` 是发布和激活时的资源就绪端口，默认按需调用 Commerce 的 `validateCheckoutDiscountPublication`，传入同一 DB session；仅读取本地资源事实，不构造 Stripe provider。调用者负责管理员鉴权，不应把这些内部写接口直接暴露给普通用户。

| 操作 | 实际行为 |
| --- | --- |
| `previewDraft({ terms })` | 同保存一样校验草稿 schema、完整奖励规划和包；checkout 草稿可暂缺资源绑定，不写 DB |
| `createDraft({ terms, now? })` | 新建 `draft`，`draftVersion=1`，`activeRevision=null`；不启用 |
| `updateDraft({ campaignId, expectedVersion, terms, now? })` | 按版本条件保存草稿；已发布条款保持不变 |
| `publish({ campaignId, expectedVersion, now? })` | 严格发布 schema + 下一版本的真实折扣资源就绪校验，再快照草稿和更新指针；保留原状态 |
| `setState({ campaignId, state, now? })` | 仅有发布版本时允许 `active / paused / ended`；转入 active 先校验该发布版本的折扣资源，相同状态为幂等读取 |
| `get({ campaignId })` / `list({ page? })` | 管理端草稿与状态查询 |
| `getRevision({ campaignId, revision? })` | 省略 revision 读取当前发布指针；显式版本可读取历史，不受状态限制 |
| `listPublished({ kind?, page?, now? })` | 只读取 active 当前发布条款，且 `startsAt <= now < endsAt`；可按发布规则 kind 筛选，无草稿字段 |

每个实际写入都会增加 `draftVersion`，包含发布和状态变化。因此客户端应保存写入后返回的版本；发布返回的是 `CampaignRevision`，之后可 `get` 取新的草稿版本。先发布、再显式激活。active 活动的再次发布会切换新参与采用的版本，已承诺的领取或奖励保留原版本。`ended` 终止后不能编辑、发布、恢复为 active 或 paused；重复设置 ended 可以返回原记录。

写操作返回 `PromotionResult`，常见拒绝为 `invalid_input / not_found / revision_conflict / not_ready / ended`。查询输入格式不合法会抛出校验异常，缺失对象返回 null。包不存在、范围不适用或依赖支付的配方返回 `invalid_input`；基础设施异常保持抛出，避免把 DB 故障写成业务成功。

管理列表与公开列表均按 `createdAt desc, campaignId desc` 做 keyset 分页：默认 50、最多 100，传回完整 `nextCursor`。分页是当前视图；并发发布、停用或时间推进会改变公开列表，不提供跨请求快照。查询本身不读新准入功能开关，调用 facade 负责决定公开可发现性；历史查询不因停止新参与而消失。

## 并发与不可变性

发布使用一个 D1 batch：先按 `campaignId + draftVersion` 更新发布指针，再以 `changes()=1` 为条件插入发布快照。前一步未命中时不创建快照；插入失败时整个 batch 回滚。插入 SQL 从实际 Drizzle `values()` 编译，保留 schema 的运行时默认 ID 和 JSON 编码，没有手工指定 ID。数据库的 `(campaignId, revision)` 唯一索引防止重号；本模块没有更新或删除发布快照的路径。

同一稳定 `rule.key` 的 kind、自然日时区或滚动间隔不能在后续发布中改变。发布查询该 key 的所有历史身份，移除后重新加入也不能绕过。奖励包、数量、时间和条件可以随新版本调整；新 key 表示显式的新资格，不能用改 key 冒充只改文案。

## 有界条款

时间戳均为毫秒，结束时间不包含边界。条款有 1–32 个唯一 key 的规则；名称最多 200 字符，通用商品选择器最多 64 个固定版本引用。表单复用 schema 导出的 `PROMOTION_MAX_RULES`、`PROMOTION_CAMPAIGN_NAME_MAX_LENGTH`、`PROMOTION_MAX_PRODUCT_REFS`，不复制数字。次数为正安全整数，预算为非负安全整数，0 不是无限额度。奖励数量上限 1,000,000，延迟和有效期为有界整数秒。所有字符串、数组均有上限；未知字段被严格拒绝，不执行脚本或表达式。

周期使用 Rewards 的共享 `MAX_PROMOTION_OCCURRENCES`，当前为 120；不复制独立上限。`every` 为 1–365，周期支持 day/week/month/year，可配置 exclusive `endsAfterSeconds`。保存、预览和发布复用 `planRewardOccurrences`，验证准入窗口两个端点的时间及总预算运算，拒绝零次可发的承诺。活动准入结束与既有参与的奖励承诺结束是不同字段。

普通奖励要求固定 Catalog 包。默认包校验复用 Billing 的真实来源选择器，拒绝依赖付款或订阅覆盖的效果、资源范围不符、缩放溢出、缺少有限窗口的周期额度等。积分的每笔到期由 Catalog 决定，`reward.validitySeconds` 是 grant window，不能替代 Catalog 的积分有效期。

`referral_payment` 必须提供原生 `referralPayment`，支持 fixed_package 和 amount_ratio，无需重复顶层 reward；`paymentWindowSeconds` 必填（1 秒至 366 天的整数秒），固定个人参与后的付款资格窗口，独立于活动准入结束时间。校验复用 Commerce 的 `validateReferralPaymentRule` 与 `maximumReferralPaymentReward`，对最大可能奖励做包/规划校验。签到必须提供 calendar_day + 有效 IANA 时区或 rolling + 正秒数，时区校验复用 Engagement 的 `selectCheckInPeriod`，拒绝固定偏移字符串；其他 kind 不能携带 checkIn。

`promotionCampaignTermsSchema` 是草稿条款，`checkout_discount` 可以暂缺整个 `checkoutDiscount`；一旦提供对象，其中 `resourceOperationId` 和 `sessionGraceSeconds`（1800–86400）必须完整且有界。`promotionPublishedCampaignTermsSchema` 在同一 schema 上要求此对象存在。发布和转入 active 还会经 Commerce 的共享 `validateCheckoutCampaignResource` 检查资源与 `checkoutDiscountRevisionId({ campaignId, revision, ruleKey })` 精确匹配、ready/enabled、snapshot 规则和 scope 一致、Coupon/PromotionCode 链、剩余额度与到期。此处依据本地核验事实；实际购买仍由 Commerce 获取最新远端事实并校验，发布不代表后续一定能采用。

## 新折扣活动的资源绑定顺序

1. 用缺少整个 `checkoutDiscount` 的 checkout 规则保存草稿，获得真实 `campaignId`，保留返回的 `draftVersion`。
2. 以 `(activeRevision ?? 0) + 1` 为待发布版本，调用 Commerce 的 `checkoutDiscountRevisionId` 生成固定资源版本身份，再通过本系统后台创建或导入 Coupon/PromotionCode；处理到 ready，不使用占位 operationId。
3. 将真实 `resourceOperationId` 和 `sessionGraceSeconds` 写回草稿，通过 `updateDraft` 使用当前 expectedVersion 保存。schema 只容许缺少整个对象，不容许空 ID 或半个绑定对象。
4. 用保存后返回的版本发布，再显式激活。publish 校验待发布版本的绑定；激活校验当前发布版本的绑定。后续新发布版本同样需要精确匹配的新资源绑定，不能沿用旧版本身份。

普通本地积分活动不进入折扣资源读路径，无需 Stripe 凭据。草稿预览不检查资源 ready，因为创建资源所需的活动身份正来自草稿本身。

## 新用户有限礼包示例

下面展示配置和显式发布步骤，不会自动执行。`welcome-credit-unit@1` 只是示例包引用，实际调用前必须在 Catalog 发布它：workspace 范围、credit_grant + explicit_grant + payment_once，单份 20 积分，Catalog expiry 如 after_days:2。示例没有创建该包或真实促销对象。

```ts
import { createApplicationPromotionCampaigns } from "@xsaas/saas-server/composition/promotion/index.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";

const terms: CampaignTerms = {
  name: "新人 7 日积分礼包",
  startsAt: Date.UTC(2026, 10, 1),
  endsAt: Date.UTC(2026, 11, 1),
  limits: { campaignClaims: 1000, userClaims: 1, userPeriodClaims: 1, budgetUnits: 7000 },
  rules: [{
    key: "welcome-verification",
    kind: "onboarding",
    conditions: { verifiedOnly: true, personalOnly: true },
    reward: { packageRef: { id: "welcome-credit-unit", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 },
    schedule: { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 7 * 86_400 },
    combinesWithReferral: false,
  }],
};
const service = createApplicationPromotionCampaigns();
const preview = await service.previewDraft({ terms });
if (!preview.ok) {
  throw new Error(preview.error.code);
}
const created = await service.createDraft({ terms: preview.value.terms });
if (!created.ok) {
  throw new Error(created.error.code);
}
const published = await service.publish({ campaignId: created.value.campaignId, expectedVersion: created.value.draftVersion });
if (!published.ok) {
  throw new Error(published.error.code);
}
// 管理员确认上线时才显式调用；发布本身不会激活。
const activated = await service.setState({ campaignId: created.value.campaignId, state: "active" });
```

准入时 Core 应占用完整七次奖励的预算，后续由 Rewards 按首次验证锚点规划并恢复；重复登录不建立第二份新人资格。`combinesWithReferral` 是显式组合条款，邀请与普通新人礼包仍是独立玩法。

## 验证与后续接线

本任务只执行 campaigns 定向 unit，当前 3 文件、39 测试通过。[policy.test.ts](../../../packages/saas-server/src/modules/promotion/campaigns/policy.test.ts) 覆盖状态、乐观版本、跨发布稳定身份、规则字段、边界、规划溢出和草稿/发布的绑定差异；[catalog.test.ts](../../../packages/saas-server/src/modules/promotion/campaigns/catalog.test.ts) 使用真实 Catalog registry 与 Billing 纯选择器验证奖励配方，隔离工作区静态 Catalog；[checkout.test.ts](../../../packages/saas-server/src/modules/promotion/campaigns/checkout.test.ts) 通过实际 Commerce 本地校验适配器和共享纯谓词验证精确版本、底层 Coupon、失效拒绝、DB session 传递和不初始化 provider。

真实 D1 batch 行为、并发和整体路径尚待父 Core / integration 窗口验证：同版本双 publish 仅一个成功；update/state/publish 竞争不残留发布快照；插入失败回滚指针；再次编辑不改变旧版本；删除再加入 key 不能改变签到口径；公开分页不泄露草稿，边界时间/暂停/终止正确过滤；checkout 草稿到后台资源准备、绑定、发布、激活可完成，资源失败不能切换发布指针或活动状态。schema 导出、唯一 migration、facade/API/页面接线与全局检查均由各自 owner 完成，本任务没有运行或应用 migration。
