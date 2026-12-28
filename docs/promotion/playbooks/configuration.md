---
schema: document
status: active
description: 促销场景手册的配置位置、准备边界、公共发布步骤与证据口径。
---

# 从玩法到真实配置

> [文档地图](../../README.md) · [领域入口](README.md)

这些手册面向 fork 模板的开发者和活动运营。数字、包名和日期都是示例，文档不会创建包、启用活动、修改远端 Stripe 或发放资产。先按下表选场景，再准备它引用的固定版本包。

| 业务目标 | 手册 |
| --- | --- |
| 不填邀请码，验证后一次获得 100 积分，7 天有效；或试用功能 7 天 | [无邀请新人礼包](./welcome-gifts.md) |
| 验证后每天 20 积分，共 7 次，每笔 2 天有效 | [有限周期赠送](./recurring-gifts.md) |
| 邀请注册奖励、被邀请人的前 3 笔合格付款返积分 | [邀请与返积分](./referrals-and-rebates.md) |
| 分发权益兑换码，控制批次、单码和单人次数 | [权益兑换码](./redemption-codes.md) |
| 固定时区每日打卡，或每次领取后等待 24 小时 | [打卡](./check-ins.md) |
| 黑五 7 折、输入码、自动优惠、Stripe 对象准备和恢复 | [Stripe 折扣](./stripe-discounts.md) |

验证与可运行示例见[场景目录](../verification/scenarios.md)：[活动发布](../verification/scenarios.md#pb-campaign-01)、[正常角色权限](../verification/scenarios.md#pb-access-01)、[收款关闭后的既有资产](../verification/scenarios.md#pb-collection-01)。目录分别列出源码、已执行证据和缺口。

## 怎样读支持状态

本组手册以 2026-11-01 工作树内的原生声明和源码为依据。并行实现仍会变化，精确字段始终以链接的 schema/contract 为准。

| 标记 | 意义 |
| --- | --- |
| 已实现源码 | 可定位到实际 selector/service/适配器；不等于本次文档工作执行过该流程 |
| 仅契约 / source-only | 有声明、工厂或局部实现，但某个持久化、配置、接线或界面环节尚未确认；只能按注明的边界消费 |
| 目标 | 完整体验或未来能力，不能向客户承诺已经可用 |

文档核验与运行验收分开：当前实现及待修方向见[五域统一架构](../architecture.md#五域协作当前调用与事实所有权)，已执行/失败/未执行见[主控验证总览](../verification/README.md)。架构中的提议和私有修复源码不代表候选已具备该能力；本轮只核对文档路径与空白，不执行运行检查。

## 配置分别放在哪里

| 对象 | 真实来源 | 操作者需要做的事 |
| --- | --- | --- |
| 权益、钱包、包 | [Billing Catalog 说明](../../../packages/saas-server/src/modules/billing/catalog/README.md)、[原生声明](../../../packages/saas-server/src/modules/billing/catalog/contracts.ts)、[schema](../../../packages/saas-server/src/modules/billing/catalog/schemas.ts) | 在 `apps/starter/catalog/<collection>/<id>/<revision>.json` 新增定义，追加到 [manifest](../../../apps/starter/catalog/manifest.json) 的新 release；保留旧版本 |
| 活动草稿、发布版本、状态、次数预算 | [CampaignTerms / services](../../../packages/saas-server/src/modules/promotion/contracts.ts)、[campaign schema](../../../packages/saas-server/src/modules/promotion/schemas/campaign.ts)、[持久服务](../../../packages/saas-server/src/modules/promotion/campaigns/index.ts) | 服务保存到 D1；没有名为 `promotion.config.json` 的自动加载入口 |
| 新参与开关 | [application/promotion.ts](../../../packages/saas-server/src/composition/promotion/index.ts)、[typed definitions](../../../apps/starter/config/definitions.ts)、[项目配置](../../configuration.md) | `FEATURE_PROMOTION_ADMISSIONS_ENABLED` 默认 false，解析为 `ServerConfig.switches.promotionAdmissions`；已有 setup 同步声明 |
| Stripe 账户/模式、商品/价格绑定 | [现有 Stripe bindings](../../../apps/starter/catalog-bindings/stripe.json)、[Commerce contracts](../../../packages/saas-server/src/modules/billing/commerce/contracts.ts)、[项目 setup](../../setup.md) | 明确账户和 test/live，先完成凭据和商品绑定；促销资源不能替代它们 |
| Coupon、Promotion Code、本地操作回执 | [资源契约](../../../packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts) | 通过授权资源服务准备、创建/导入、核验；D1 保存原操作和远端身份 |
| 管理员与用户输入 | [admin schema](../../../packages/saas-server/src/modules/promotion/schemas/promotion-admin.ts)、[customer schema](../../../packages/saas-server/src/modules/promotion/schemas/promotion-customer.ts) | 身份、工作空间、可信时间由服务端解析；不要从浏览器提交任意奖励命令 |

本组实例复用已在工作树 manifest 发布的参考包，均不上架、不自动发放：

| 固定包版本 | 实际效果 | 场景 |
| --- | --- | --- |
| [promotion-reference-credit-7d@1](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json) | 1 积分，原 startsAt 起 7 天有效 | 一次性欢迎积分、邀请、兑换、签到 |
| [promotion-reference-credit-unit@1](../../../apps/starter/catalog/packages/promotion-reference-credit-unit/1.json) | 1 积分，原 startsAt 起 2 天有效 | 有限周期每日 20 积分 |
| [promotion-reference-trial@1](../../../apps/starter/catalog/packages/promotion-reference-trial/1.json) | 参考功能，grant window | 7 天功能试用 |
| [promotion-reference-trial-quota@1](../../../apps/starter/catalog/packages/promotion-reference-trial-quota/1.json) | 同功能 + UTC 月 100 base quota | 功能/额度组合试用 |

fork 若删掉这些定义，先按 Catalog 流程准备自己的固定包。活动 JSON 表达 `CampaignTerms`，批次 JSON 表达对应服务命令；不要把包、活动和批次混成一个导入文件。后台表单也不意味着支持粘贴任意 JSON。

## 四种时间与两种数量

| 字段 | 作用 |
| --- | --- |
| `CampaignTerms.startsAt/endsAt` | 新参与窗口，UTC 毫秒，开始包含、结束不包含 |
| `schedule.interval/every/occurrences/endsAfterSeconds` | 从固定参与锚点规划有限次数；最后一项是相对锚点的截止秒数 |
| `reward.delaySeconds/validitySeconds` | 原奖励开始延迟及可选 grant window；`validitySeconds` 不通用地覆盖钱包积分到期规则 |
| 包中 `credit_grant.expiry` | 每笔积分的实际有效期；`after_days` 从原发放开始计算，语义由 Billing 拥有 |
| `quantity` | 包数量乘数；100 积分包 × 1 与 1 积分包 × 100 才得到相同名义积分量 |
| `budgetUnits` | 运营定义的整数成本，既不是钱包余额，也不是自动换算的货币；周期承诺在准入时合计预留各期成本 |

不要把空的 Reward `expiresAt` 显示成“积分永久有效”。Rewards 的 `assetExpiresAt/displayState` 来自真实 Billing 资产；包的 `after_days` 可以在 Reward window 为空时仍让积分到期。精确规则见 [Billing selector](../../../packages/saas-server/src/modules/billing/fulfillment/selector.ts)、[Reward projection](../../../packages/saas-server/src/modules/promotion/rewards/projection.ts)。

## 通用准备与发布

1. 选择一个玩法及个人受益者，确认目标钱包/权益单位。先准备示例所需的包；无需为了赠送而创建一个收费商品或把包上架。
2. 将示例包作为新 Catalog 定义发布。积分赠包采用 `eligibility:"explicit_grant"`、`schedule.kind:"payment_once"`；功能/容量/额度采用 `validity:"grant_window"`。普通付费订阅包可能不符合 Promotion 的来源校验，见 [validateCampaignPackage](../../../packages/saas-server/src/modules/promotion/campaigns/catalog.ts)。
3. 通过 `previewDraft({terms})` 校验包引用和配置，再 `createDraft({terms})`。原生服务返回的 `ok:false` 需要先处理；纯 JSON 合法不代表包已发布。
4. 保存返回的 `campaignId`、`draftVersion`。更新用 `updateDraft({campaignId,expectedVersion,terms})`；发布用 `publish({campaignId,expectedVersion})`。每次重新读取最新版本，遇 `revision_conflict` 合并当前草稿后再尝试。
5. 发布产生不可变 revision，随后显式 `setState({campaignId,state:"active"})`。发布和激活是两个动作。开关、时间、资格、次数和预算仍会决定真实准入。
6. 用本地或已明确授权的测试环境观察参与、Claim、Reward 和 Billing 资产。记录真实 campaign/revision/rule/package、原受益空间和回执，不用成功页面替代到账证据。
7. 暂停新参与用 `state:"paused"`；恢复新参与可设回 `active`。`ended` 是终态，不能重新激活。停止活动不等于取消已受理的 Reward。

源码中的运营入口为 `/admin/promotions`，见 [workspace](../../../packages/saas-admin/src/features/promotions/_components/workspace.tsx)；它仍需页面、action、服务及部署同时就绪。文档使用服务操作名表达运营动作，只有具体页面源码确认后才把某动作称为已有界面能力。API/MCP 注册和可用操作以实际生成文档为准，本组手册不猜测 HTTP 路径、scope 或 tool 名。

## 组合与运营边界

- 最容易复用的设置是每个独立准入玩法一个 campaign：新人积分、新人试用、打卡、兑换和邀请分别限额。当前 [Core usageQuery](../../../packages/saas-server/src/modules/promotion/claims/service.ts) 按 campaign 汇总次数/预算，`userClaims/userPeriodClaims` 统计 actor；它们不能直接当成“邀请人累计最多收多少”的开关。同活动多规则需要为共享计数留出额度。
- `rule.key` 是稳定业务身份，改奖励版本不会重置同账号新人资格或当天打卡。不要靠改 key 绕过已承诺条款；明确的新一轮活动应有新的业务身份。
- 新人规则与邀请规则同享需双方的 `combinesWithReferral:true`；[Engagement selector](../../../packages/saas-server/src/modules/promotion/onboarding/policy.ts) 是实际裁决来源。多个命中的默认新人规则中只要有一个不允许邀请，就会排除本次邀请奖励。
- 一个现金购买只选一个折扣。返积分另由 `combinesWithDiscount` 决定；钱包积分、功能授权、现金优惠不是同一种权益。
- Enrollment只固定资格与原条款，不占奖励预算；首个成功Claim才预留完整奖励计划。首次准入仍可能因共享次数/预算永久拒绝，不能把Enrollment或`pending:false`当作已承诺到账。
- 旧Enrollment按旧revision limits准入，但活动usage跨revision、跨玩法累计；新revision把100降到10不构成全活动统一硬上限。Checkout使用当前revision且在provider前占优惠准入名额；该计数不是成交数，当前没有自动release，放弃/失败/未知也可能继续占用。
- `claim.ok` 表示受理/重放，`Reward.status` 表示履约状态，Billing资产表示实际到账/到期/冲正。原source hold永久停止未发效果、保留已发资产，没有unhold；不能承诺普通retry解除hold或冻结已发余额。精确政策见[结构性发现](../architecture.md#结构性发现与处置方向)。
- 后台持久事实集合纯读；客户精确资产/summary读取可先恢复原购买与due grants。诊断先保留读取前状态，再观察读取后的原source/资产，不能据此反推scheduler已完成。

## 查错顺序

| 现象 | 先检查 | 合适的后续动作 |
| --- | --- | --- |
| `invalid_input` | schema、已发布 packageRef、来源适用性、时间单位、周期上限 | 修正草稿并预览；不要手改 D1 历史版本 |
| `disabled/not_active/not_started/ended` | 新参与开关、活动状态和窗口 | 区分新的准入与已有回执恢复 |
| `unverified/suspended/target_mismatch` | 实时身份、个人空间、来源持久事实 | 解决身份/归属问题，不指定他人 workspace 绕过校验 |
| `limit_reached/budget_exhausted` | campaign 的共享计数、完整周期成本和码批次限额 | 核对规则后作正式运营决定；不自动清零 |
| Claim 已有但积分未见 | 原rewardId、固定包、履约及source hold/cancel | 临时失败可由授权入口重试原Reward；永久hold不是普通重试可解除，不新建另一份赠送 |
| Stripe 结果未知 | 原 scope、operationId、requestKey 和 provider 快照 | 按[资源恢复手册](./stripe-discounts.md)核对原操作 |

准备上线时仍需各域/总控给出 D1 并发、Auth、浏览器和 provider 验证；本地链接与 JSON 核验只证明这组文档自身可读。
