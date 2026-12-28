---
schema: document
status: active
description: Native Checkout and legacy Subscription/PaymentElement discount admission and recovery.
---

# 结账优惠

> [文档地图](../../README.md) · [领域入口](README.md)

实现入口是 [checkout contracts](../../../packages/saas-server/src/modules/promotion/discounts/checkout/contracts.ts)、[生产组合](../../../packages/saas-server/src/composition/promotion/index.ts) 和 [纯选择器](../../../packages/saas-server/src/modules/promotion/discounts/checkout/policy.ts)。活动发布与后台字段由 Core/Surfaces 拥有；Stripe 资源生命周期见 [commerce-resources](resources.md)，实际成交/退款见 [commerce-facts](facts.md)。

## 可调用接口

| 原生入口 | 行为 |
| --- | --- |
| `createApplicationCheckoutDiscountService({db?,now?})` | 真实 D1 准入、当前活动读取及资源同步；调用方先完成 Billing 授权 |
| `preview(context)` | 只读资格/报价；实际 Stripe 资源同步可更新本地核验记录，不创建远程资源 |
| `admit({context,requestKey,requestPayload})` | 先读取原收据，再调用与预览相同的选择器；条件 INSERT 固定采用条款 |
| `getAdmission({target,requestKey,requestPayload})` | 按完整 workspace/resource 范围恢复；变更参数返回冲突 |
| `linkProvider({admissionId,providerObjectId})` | 只允许首次关联或关联同一对象 |
| `validateCheckoutDiscountPublication({campaignId,revision,rule,db,now})` | 仅本地 D1 读取；发布/激活核验，不初始化 Stripe |
| `checkoutDiscountRevisionId({campaignId,revision,ruleKey})` | 资源 `revisionId` 的唯一构造器；使用 JSON 元组 |
| `resolveLegacyCheckoutProduct({priceId,interval,registry,resolvePrice})` | 已配置的套餐/附加项价格 → 固定 Catalog 商品；未知返回 null |

`context` 的 actor、验证/封禁、个人空间、注册时间、provider scope、商品、价格、数量和 customer 都由可信服务提供。浏览器只选 `discount:{code?,campaignId?,ruleKey?}` 并提交请求键；`resolveCheckoutDiscountActor` 从真实用户/个人空间记录读取资格事实。公开 Billing facade 保留现有身份、audience 和 RBAC，不接收浏览器指定的 actor/provider/金额。

## 规则与窗口

`PromotionRule.kind="checkout_discount"` 发布时必须设置 `checkoutDiscount:{resourceOperationId,sessionGraceSeconds}`。自动优惠引用 Coupon 操作；用户输入码引用 Promotion Code 操作。后台准备资源时，用目标活动版本调用 `checkoutDiscountRevisionId`；不能手写另一个编码。

用户输入码优先，错误或不适用的码不会回退到 Coupon 或自动活动。一次只采用一个优惠；多个同时适用的自动优惠返回 `ambiguous`，由运营消除重叠或由用户明确选择活动。无适用自动优惠仍可原价购买。码始终传给 Stripe `discounts:[{promotion_code:…}]`；只有直接 Coupon 才传 `coupon`。不开放第二个 Stripe 码输入框。

选择器核验固定商品版本、远程 Product、币种、数量、客户限制、最低金额、远程状态/次数/期限和活动规则；first-time 限制继续由 Stripe 对持久 Customer 执行，本地 campaign/user 次数另行持久约束。实际 Stripe 原生购买复用 workspace Customer，避免每次购买新建客户绕过限制。

Coupon 总兑换 cap 与每个码的 cap 分开核验。例如父 cap2、A/B/C 各 cap1：A 用完后新请求 A 拒绝、B 仍可用；B 用完后即使 C 的计数为0，父总量已满也拒绝 C。活动/用户次数不能替代这些远程计数。显式选择的码失败时始终拒绝，不回退到同父 Coupon 或自动优惠。

兑换截止条件是 `now < deadline`；父 Coupon 的 redeemBy 与子码 expiresAt 独立核验。原生边界用可精确转秒的 deadline 在 -1/0/+1ms 测试；真实 Stripe 资源到期验收必须记录实际墙钟与远程状态，不能用订阅 test clock 推断全局 Coupon/码到期。到期实验须保留父期限、父子 cap 与活动余量。

年付价格已经是年付基础价，不再次乘月数或重复应用年付折扣。当前两入口各创建一个原价行：先以原始 `amountMinor × quantity` 得到行小计，再计算百分比减免并四舍五入到货币最小单位，恰好半单位向上；不能逐件先舍入。例如 `500 × 12.5%` 减免 63，数量 2 时整行减免 125，不是 126。固定金额优惠对整行只减一次，并以行小计为上限；原金额、数量和乘积必须仍为安全整数。

此规则的唯一实现是纯选择器内的 `checkoutDiscountMinor`，使用 BigInt 保持乘除与半单位边界精确；预览和准入复用它。预期值只描述首笔基础小计，不代表税、抵扣或实际现金。实际金额只来自可信 provider 事实。已采用的收据先于当前规则读取，历史报价不会因舍入修复而重写。`combinesWithReferral` 随优惠快照固定，返利策略还需同时允许与折扣组合。

活动结束是停止新准入的边界，已采用 Session 的支付窗口由固定 `createBefore` 决定，可晚于活动结束。`sessionGraceSeconds` 支持 1800–86400；运营应留出创建网络耗时，例如配置 3600 秒。Stripe 要求创建时剩余至少 30 分钟，恰好 1800 秒的配置可能因延迟被拒绝；重试不会自动延长窗口。Coupon/码远程兑换期限也可能拒绝尚未成功创建的请求，不能把本地准入当作远程创建成功。

## 两条实际购买入口

原生 [Commerce startCheckout](../../../packages/saas-server/src/modules/billing/commerce/service.ts) 在购买前固定准入、原绑定和 `billing_purchase.discountSnapshot`；失败重放使用原购买 ID 和 provider key。已有购买先于新收款开关和当前活动读取，所以暂停新活动不会替换旧优惠。原有 Analytics context 绑定和 checkout producer 调用保留；Analytics 不决定优惠资格。

现有 [订阅命令](../../../packages/saas-server/src/modules/billing/README.md) 使用相同准入服务，校验真实 Stripe Price 的金额/币种/周期及 Catalog 商品后，使用 `team-subscription:<admissionId>` 创建订阅。即使没有折扣，也保留完整 provider context；价格配置变化不能改变未知结果重试。Provider 关联、团队订阅槽和完整快照可按同一收据恢复。

PlanCards 提供紧凑的码输入，保留实际首张 invoice 金额，并在浏览器 session storage 保存请求键与选择以支持刷新后重试。输入码会显示即时付费的订阅操作；未输入码的原 SetupIntent 试用路径保留。此切片没有为既有试用、套餐变更、附加项变更补加折扣。

Stripe 完成的零额 paid invoice 可以没有 client secret；action 返回 `paymentComplete:true` 并刷新已核验订阅状态，不打开空 Payment Element。原生 `no_payment_required` 的零额完成由 facts adapter 履约，但不算现金付款/返利。异步支付由签名校验的 webhook 完成，不由浏览器成功页发放。

## 原购买的支付状态与页面恢复

`CheckoutResult.payment`与可空的`url`表达不同事实。待支付且有URL时跳转原Checkout；待支付且无URL或动作结果未知时显示未确认并保留原请求。已付款、已取消、已退款、争议中的原购买重放展示服务器记录的支付状态，即使仍有旧URL也不再次跳转付款。已完成Stripe Session的URL允许为空，不得为满足页面跳转填造URL、创建替代Session或把已知状态改为pending。

页面复用已有支付状态翻译，并保留相同草稿和请求键。显示已付款只确认支付投影，不能据此声称权益已履约或邀请奖励已到账；这些仍分别查询原source、Grant和返利记录。Sandbox的P1/P4已付款重放核对页面paid状态、原购买/准入/Session唯一及资金资产不重复；未付款重放继续核对原Checkout跳转。

## 收据与查询

准入持久保存期望优惠、活动/规则版本、原价格与 customer，包含无优惠的采用结果。Checkout 与奖励 Claim 使用 Core 的 `promotionUsageQuery` 同一人口；活动、用户总量和固定 `checkout` 周期次数分别执行条件限制，无优惠收据不占优惠名额。未知 provider 结果不释放本地次数，不靠 TTL 重新开放；同键不同参数返回冲突。23 小时后仍未确认的创建不再自动 POST，保留原键并进入核对，防止 Stripe 去重记录过期后重复创建。

原请求键和完整参数恢复先于读取当前活动/资源，因此 cap 用尽或期限已到后，已关联收据仍返回原 admission/Session 和固定优惠快照；不会创建第二个 provider 对象或再次占次数。新请求仍须重新准入，变更原参数冲突，不能换绑原 provider 对象。该恢复不延长原 Session 的支付/创建期限，也不重新采用 once 折扣或撤销已有订阅 Discount。

原生购买列表已附带 `orderFacts`，来自 Orders 的有界 D1 批量 reader，区分 expected、实际各次付款和 unrecorded/review。续费不能累加为原订单首笔金额；缺失的历史金额不能视为零。History/API/UI 安全投影由父级协调独立 owner 接线。

原生历史页的 [CatalogCheckoutButton](<../../../packages/saas-client/src/features/dashboard/billing/history/checkout-button.tsx>) 已提供码输入，并在 `sessionStorage` 按 user/target/product 保存原请求键与完整选择；已有草稿以只读码和重试按钮恢复，`CatalogCheckoutRecovery` 还呈现已不再出售的原商品版本。[总控 P0 验收](../../../.controller/promotion/verification/integration.md) 的 one_time r9 与 monthly 首单 r1 实际证明了码输入、真实付款、停用后新请求拒绝，以及原 key/Session 恢复。实现保留新购买关闭时的已有草稿恢复，但这些 P0 结果不代表已执行开关/readiness 切换、商品下架或存储异常的全部浏览器分支；无可用原草稿时仍须正常新准入。

## 验证范围

已执行本域纯选择器、假收据 store、生产 SQL 在 SQLite 假 D1 session 中的执行、安装版 Stripe SDK 的内存 HTTP 序列化、现有订阅 action 和 Catalog 解析定向单测。覆盖码优先、年付、范围/版本/限制、持久重放、无优惠重放、混合活动最后名额被 Core Claim 抢先占用、选择后暂停/资源停用、原 provider key、零额 invoice、关闭新购买后的恢复，以及未配置收款但 requested=true 的 readiness 拒绝。

最终本域命令涵盖 `checkout/tests`、Catalog `resolve.test.ts` 和现有 `billing.actions.test.ts`：68 通过、1 跳过，7 个文件；所有修改范围的 `git diff --check` 通过。

未运行全仓 lint/typecheck/unit、D1 integration、build、E2E、浏览器验收或 fallow；没有生成/应用迁移、提交、部署或真实 provider 写入。D1 条件准入和完整页面体验仍需统一验收窗口验证，不把内存 fake 当作真实 Stripe/D1 验收。

后续 [P4 SOURCE](../../../.controller/promotion/verification/payments/p4-source.md) 的新增定向用例为 policy20 + service3，共23通过、旧34跳过；覆盖独立父子 cap、显式码拒绝无回退、期限边界、十三种身份/规则漂移，以及用尽/到期后原已关联收据恢复。计数/时间与收据 store 均为合成输入；定向静态检查通过，真实 Stripe 墙钟到期、D1 条件写入和浏览器结果仍由总控另行验收。
