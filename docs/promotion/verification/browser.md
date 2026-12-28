---
schema: document
status: active
description: Promotion浏览器场景、原生数据库关联与实际执行证据边界。
links: [scenarios.md, ../../../.controller/promotion/verification/browser.md, ../surfaces.md, entitlements.md]
---

# Promotion browser verification

> [文档地图](../../README.md) · [领域入口](README.md)

执行所有者：surfaces-levefa；统一运行窗口：zulupe/hazu。沿用Vitest、Playwright和既有app-frame hydration helper，不增加runner。测试源码写入不等于浏览器通过；当前仅准备场景，未运行浏览器、真实provider或部署。

## 状态与证据模型

| 场景 | UI事件与预期迁移 | 独立D1不变量 | 证据边界 |
| --- | --- | --- | --- |
| PB-REDEEM-01 | admin表单预览/保存/发布/激活→UI生成批次→独立customer兑换，丢失响应后刷新并原键重试→admin原奖励恢复→customer到账及Billing历史 | 1 Claim→1 Reward；相同requestKey；fulfillment/source/grant/bucket/ledger连通，原target/package/expiry固定；五种bucket状态与ledger delta守恒 | 账号可seed，活动/批次/领取/原重试必须UI完成；admin恢复不冒充scheduler执行 |
| PB-CHECKIN-01 | admin配置自然日/滚动签到→customer领取→刷新显示下一次时间及禁止重复 | 同一actor/rule/period只有1 Claim；Reward保留原期与目标 | 不伪造server时间；跨真实日界与并发由D1资格套件验证 |
| PB-WELCOME-01/02 | admin配置无需邀请的有限日礼包→无邀请新账号真实注册/首次验证→customer进度→重复登录 | 无referrer；入场一次，7个独立occurrence、固定起点/终点与数量；首次可发项原source交付 | 不以seed注册/Claim代替首次验证；未来周期/试用/到期执行另由原生集成验证 |
| PB-ACCESS-01 | 普通用户进入自己中心；导航不显示后台操作，直接后台入口按既有admin布局拒绝；其他用户不能看资产 | 未产生admin写；不同personal workspace隔离 | 常规角色行为，非攻击/越权漏洞探测 |
| PB-DISCOUNT-01负分支 | context读取遇网络失败→明确错误/刷新；准备/创建/导入不可提交 | resource表无新增 | 故障仅在浏览器读context传输；不证明真实Stripe故障或任何provider写 |
| PB-ORDER-01 | 浏览器展开自己的订单，分别读冻结预计、初次实际与续费实际；另一账号不见原订单 | 使用关联purchase/snapshot的隔离合成测试fixture，实际0和未知不混淆 | 仅证明已存事实→原生projection→授权UI；不证明provider采集或真实收款 |

完整资产链以[原生权益验证](./entitlements.md)为准：`promotion_claim.claimId → promotion_reward.claimId → reward.fulfillmentIds / billing_fulfillment.id → fulfillment.grantId / billing_grant.grantId → billing_source.sourceRecordId → billing_bucket.grantId → billing_ledger.bucketId / billing_event.eventId`。检查每笔原来源而非全站余额；bucket五状态之和等于grant.amount，各状态等于相应ledger delta和。

## 配置与执行

`FEATURE_PROMOTION_ADMISSIONS_ENABLED`默认false。完整PB-REDEEM/CHECKIN/WELCOME路径需要父控在隔离接受窗显式true；不改生产默认。测试按父控传给Wrangler的同一canonical变量选择true主路径或false拒绝分支；未显式选择模式时这两组标记skip，不能把fallback作为主场景通过。参考包从实际Catalog中选择支持explicit_grant的单credit effect，fork删除该包时明确skip；订单fixture从真实Catalog选择支持的subscription product，缺少时仅跳过该展示场景。

测试只用local D1 explorer准备隔离账号/读取事实；订单显示专用fixture明确标为synthetic。活动与码批次不得直接seed。每个角色独立BrowserContext，pageerror单独收集，locators优先用户可见角色/标签；AntD无关联label的现有Select用局部Form.Item标签定位，不以全局nth猜目标。时间等待用可观察UI/D1条件轮询，不固定sleep。

已保存的测试活动立即登记，在afterEach/finally关闭context前由真实admin UI结束；不依赖列表第一行或共享seed用户余额。新人活动仍可能被同时注册的其他账号合法快照，因为原生条件没有测试专用email/user allowlist。父控33768据此确定：全套默认关闭E2E先运行，随后在重置local D1的18882隔离preview只运行本文件，不能和其他signup文件并行。固定build可复用，preview/data生命周期由唯一窗口管理。

父控接受命令（本域未执行）：

```sh
FEATURE_PROMOTION_ADMISSIONS_ENABLED=false pnpm test:e2e
FEATURE_PROMOTION_ADMISSIONS_ENABLED=true E2E_BASE_URL=http://127.0.0.1:18882 pnpm exec vitest run --config vitest.e2e.config.ts tests/e2e/promotion-workflows.test.ts --fileParallelism=false --maxWorkers=1
```

关闭分支由显式false的全套运行接受；未传模式的运行不会冒称该分支已执行。两个mode不能共用仍在运行的preview，必须由父控重建相应runtime/data。父控34202/34274已将同一false→true顺序接入统一接受计划与CI源码，未触发CI。命令不是运行回执。

## 执行记录

新增源码：`tests/e2e/promotion-workflows.test.ts`（8个展开case；enabled主路径7个、显式disabled分支1个，非两次均8个）；`promotion-workflow-helpers.ts`（真实表单、独立账号与Claim/Reward/source/资产证据）；`promotion-order-fixture.ts`（只供展示的合成订单）。三个无准入依赖的场景在两种mode均运行，不能把重复运行计为独立场景。

现有覆盖：`promotion-referrals.test.ts`证明分享候选→真实注册/验证的归因保留；`billing-history.test.ts`/`billing-console-assets.test.ts`覆盖本地历史/资产与权限，原文件不修改。新文件补原缺少的后台配置到客户受理、丢失响应原键重放、固定有限礼包与原Billing账本关联；不重复建立SDK harness，generated SDK跨域场景由zulupe拥有。

本域执行：Node24 `stripTypeScriptTypes`对三个新增TS模块的语法解析、显式逐行尾空白检查及 `git diff --check` 通过；不加载imports、不检查类型、不启动Vitest/browser。浏览器8个case均未执行，不能用语法检查替代。

仍未证明：真实浏览器实际运行、Stripe成功context及资源全生命周期的运行结果、provider真实折扣采集/收款、试用专用UI、跨真实日界/未来7次自动发放、scheduler调度、并发准入。这些分别由统一窗口及[原生权益验证](./entitlements.md)、支付/资格与跨域集成补足，不以合成订单或admin重试冒充。

## Opt-in真实Sandbox源码

新增`tests/e2e/promotion-sandbox.test.ts`及`promotion-sandbox-{helpers,fixture,checkout}.ts`。PB-DISCOUNT-SANDBOX-01只在`PROMOTION_STRIPE_SANDBOX_OPT_IN=1`时运行；显式开启但配置不全时失败，不能skip冒称成功。未执行browser/provider写。通用8case与此case是不同证据，不相加为已通过数。

真实UI路径：checkout草稿预览/保存→只读已验证test账户context→prepare Coupon（D1无远端ID）→资源查询中原prepared操作create（原operation/request/provider key不变）→创建同Coupon PromotionCode→query/sync/recover保留原对象→绑定固定campaign/revision/rule→publish/activate→pause/resume→不同普通用户从Billing购买表单填码并打开真实`cs_test_` Session→刷新原key重放→同Session托管页填写Stripe公开测试卡并提交→等待真实listener使D1订单paid、原payment snapshot及purchase来源权益到账→客户Billing显示实际折扣/现金与积分。随后停用Code，新的普通用户新购被拒绝；原用户恢复原保存请求仍返回原Session，purchase与admission各一条。清理由实际UI停用本活动revision所有资源并结束已发布活动，验证终态操作按钮禁用。

父Coupon下拉现在同时展示比例与原operation引用，避免多个同折扣Coupon选项无法分辨；不要求手填ID。页面workspace刷新key纳入`activeRevision`，使发布结果能更新Activate按钮。准备/创建的失响应unknown分支仍由native资源集成验证，本case的ready恢复不冒充unknown故障证据。

输入/中间回执由[支付Sandbox harness](./stripe-sandbox.md)的`manifest.mjs`独占验证。输入JSON为`{runId,accountId,mode:"test",apiVersion,product:{id,revision,kind,interval,productId,priceId,amountMinor,currency}}`；kind为one_time/subscription，interval为null/month/year。reader在当前Catalog及真实只读Stripe scope/Price上核对；root原本没有在售one_time，输入不能凭空把`credits-500`宣布为在售。父控36031/37509授权harness只在独立候选生成两个全新测试product ID/revision：真实一次Price及真实monthly Price分别绑定在售，subscription显式无试用，复用真实paid_coverage积分包；正式root sales与旧immutable定义不变。

两种各用独立run/input/receipt通过同一个browser case调用，不以独立SDK subscription冒充native购买。Billing历史现在展示真实Catalog所有sales，使用同一CatalogCheckoutButton/admission/action，标明一次/月/年及已配置试用；没有测试专用购买界面。subscription仍在原hosted Session输入测试卡，读取原首Invoice的paid InvoicePayment对应原PaymentIntent；确认Session/Invoice/PI和native snapshot金额一致、paid事实已处理、原purchase来源权益及客户显示。续费/test-clock另由支付harness从原subscription IDs补充独立回执，不混作首次购买证据。

运行接缝由父控拥有，仅需现有E2E prepare/reset/build/preview可接收以下测试配置，不新增runner框架：

- 独立候选/本地D1；已验证test credential的preview env-file、对应test scope、`FEATURE_PROMOTION_ADMISSIONS_ENABLED=true`及新checkout启用。
- `PROMOTION_STRIPE_SANDBOX_OPT_IN=1`、`PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT`、`PROMOTION_STRIPE_SANDBOX_BROWSER_INPUT`与`PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT`；`E2E_BASE_URL`为隔离loopback preview。scope/API/商品价格必须由reader验证。
- 真正付款场景开始前，单独`stripe listen`真实forward已就绪，preview使用对应签名secret。listener原provider事件和本地handler/D1处理记录是另一份证据。

现有共享globalSetup固定`apps/starter/host/.env.example`且会reset/build/启动preview，因此不能直接把新case的环境变量传给现有默认命令就宣称已经获得真实key预览。父控36283将扩展该测试接缝并统一启动/停止/清理；本域不改共享runner、不运行CLI listener。

中间回执按0600写入，只保存原campaign/resource/purchase/Session/keys及`stage:checkout_created`、`paymentEvidence:not_collected`；过程及清理结果写同路径`.progress.json`。`promotion-sandbox-checkout.ts`按父控36731自动填写Stripe公开测试卡，只完成原托管Session，不另造PaymentIntent或CLI trigger。其`.payment.json`单独记录hosted提交、listener后订单paid、已处理payment fact、原event/payment ID、实际金额及关联fulfillment/source/grant/bucket/ledger；缺任意D1结论时主case失败，不能只凭返回页判成功。该文件是本地事实观察；父控与harness仍需原provider event/read-only对象核对及真实forward投递回执。不保存credential、浏览器session cookie或完整Checkout URL。Session创建的provider request key若浏览器无法观察则保留unknown，由原provider事件补证，不能凭字符串公式伪称观察。

保留真实500 minor一次Price和12.5% Coupon的半分边界。helper从原Stripe Session和原PI独立读取实收金额；subscription额外读取原首Invoice/InvoicePayment，不用本地quote计算actual。`.payment.json`在金额断言前先保存`providerActual`、`nativeActual`和`quoteComparison:{expectedDiscountMinor,actualDiscountMinor,deltaMinor,matches}`。即使不同也保留有符号差额与matches=false；native actual须与provider actual独立相等，本地quote比较放在case最后。故某运行可已记录paid/权益但最终quote断言失败，父控仍应采集原provider事件证据并报告差异，不能改Price或比例掩盖它。

币种比较按原生monetary snapshot的大写contract规范化provider副本，并单独要求native currency等于fixture的大写值；原provider/native/fixture字符串原样保留，`usd`/`USD`表示同一币种，`USD`/`EUR`仍失败。此规范化不参与金额或quote差额计算。

## Surfaces状态与边界断言映射

| 本域状态/事件 | 合法与拒绝、边界 | 真实断言位置与执行层 |
| --- | --- | --- |
| 已认证读/写→live角色变化 | 每次重取actor；staff降权拒绝；public account/team和read/write scope分开；native拒绝不改写为成功 | `packages/saas-server/src/modules/administration/promotion/service.test.ts`、`packages/saas-server/src/modules/promotion/customer/service.test.ts`、`packages/saas-server/src/runtime/http/routes/promotion/promotion.test.ts`：定向unit已运行；服务stub边界，不是D1角色并发 |
| 缺context→context失败/成功→prepare/create | 缺验证禁止表单及submit写入；真实test scope与商品匹配后才prepare/create；draft未绑定允许保存，publish仍归native校验 | admin `_tests/forms.test.tsx`定向unit6项通过；PB-DISCOUNT-01故障及Sandbox成功均为browser源码未执行 |
| 未保存→已保存checkout→in-flight→失败/未知→恢复 | 保存并回读完整payload后才action；连续submit合并为同一次；失败解锁但不换code/key；scope/account/resource/product revision隔离；storage失败或超长/破损输入拒绝 | `checkout-draft.test.ts`13项、`checkout-button.test.tsx`6项定向unit通过。保存/刷新/禁新购/未上架版本恢复，含实际submit/callback；不证明D1并发锁 |
| draft→published revision→active→paused→active→ended | workspace刷新包含新activeRevision；结束后edit/publish/activate/pause/end禁用 | Sandbox成功与通用helper清理中的UI/D1断言；browser未执行。native非法迁移/version冲突由core套件拥有 |
| prepared→ready；ready→sync/recover；enabled→disabled→recover；Checkout submitted→paid→fulfilled | 原operation/request/provider key固定；disabled终态不复活；新购拒绝且原Session/key恢复；托管页提交与listener/D1 paid、实际amount、原source资产分别等待并断言 | Sandbox源码的真实UI+D1断言未执行；原provider读取/投递、unknown/write lease/同异key冲突/并发由[支付harness](./stripe-sandbox.md)及native资源D1套件证明 |
| 预计→实际初付/续费/未记录 | 整数预计守恒；实际0与unknown区分；用户不见provider私有键；过期/部分冲正独立呈现 | `packages/saas-server/src/runtime/http/routes/promotion/promotion-order-response.test.ts`、`promotion-screen.test.tsx`定向unit通过；PB-ORDER是明确synthetic展示fixture，非provider付款 |
| 时间/金额/次数 | 视图保留UTC与locale显示及finite进度、原到期；UI不决定budget/cap/日界/真实扣款 | screen、playbook native schema与response unit已运行。边界准入/金额/周期/终态重放/恢复/并发以core/engagement/rewards/commerce原生pure与D1记录为准，不在本域复制业务判定 |

本次补一条实际submit竞争回归，验证`submitting`守卫在React下一次render前拦住第二次事件；这与数据库并发竞争是两层。权限仅正常授权/角色回归，不构造漏洞复现。所有D1/browser断言在这里标为源码，真实执行记录由唯一窗口补入。
