---
schema: document
status: active
description: 玩法、原生状态模型、D1与Client及浏览器证据共用的PB场景索引。
---

# 促销玩法验证场景

> [文档地图](../../README.md) · [领域入口](README.md)

这里是[七份玩法与配置手册](../playbooks/configuration.md)共用的场景定义。PB 编号及页面内同名小写锚点稳定，测试标题、领域报告和运行记录引用同一个编号。每个案例给出业务结果、配置及关联断言；精确状态迁移、金额/积分规则仍由原生 contract 和领域审查拥有。统一方法与接受状态由[验证总览](./README.md)维护。当前五域职责、跨域完成与政策限制以[统一架构](../architecture.md#五域协作当前调用与事实所有权)为准；这里只映射原PB承诺、操作边界与证据，不新增状态或DTO。

**证据归属：** 文档 owner 本轮只做链接/JSON/空白轻检，没有亲自执行 unit、D1、SDK、浏览器或 provider。下文实际运行归属主控 zulupe，来自其独立候选和日志；领域报告中的“本域未运行”不等于主控未执行。“已有源码”只描述声明，“已执行通过”必须带具体范围；不能用文件存在、HTTP 200、截图或另一配置的通过替代未执行路径。

**主控接受入口（2026-11-03 06:28 UTC）：** 最终五域unit133文件2152pass/1skip、核心真实D1 54文件577pass/1条件skip及canonical Client13/13已通过，各层回执独立，不累加重复执行。固定native浏览器原80case逐项支持74pass/0fail/6条件skip；enabled原8case为7pass/0fail/1模式skip，包含真实验证后WELCOME七期承诺、当期calendar/rolling checkin及REDEEM丢回复→原key/同reward→真实发放/ledger完整链。原四AUTH/team稳定失败已按native身份/控件/验证契约修正并4/4通过。APIKey桌面/手机组件原配置实际34cases，28pass6fail后共用弹窗最小pending禁用/稳定标签修正使六原例6/6；按逐case支持34/34，非单轮重跑。旧RED完整保留，定向未选择不算覆盖。最终候选Stripe P1r2及P3-auth-r2（含P2）已实际通过并独立接受，旧P1r9/P2r4/P3两类r3/P4r1仍各属原固定版本；P4限次/码墙钟到期未在最终候选重跑。最终audit已实际运行exit1/101.765s、整仓发现保留；root types/lint旧RED保留；固定native候选最终完整typecheck已exit0/53.112s，不能自动外推到其他Agent后续root变更。当前权威回执见[主控记录](../../../.controller/promotion/verification/controller.md)及[验证总览](./README.md)。


权限补充：此前需显式opt-in的四个既有APIKey场景现均有实际通过记录：内部密钥交付/refresh故障与部署default-on继承在`e2e-native-api-key-optins-1`通过；真实D1非空读取故障恢复和全局开关旧grant/stale editor拒绝/恢复在`e2e-native-api-key-optins-2`原预算2/2通过。首轮缺隔离目录入口参数及cleanup覆盖primary错误的RED保留；仅修执行参数与测试错误保留，不放宽原guard/断言。剩6条件skip中，四个promotion开启分支有独立enabled接受；APIKey默认off浏览器配置和当前Billing关闭时的非空history没有该配置运行，不补写成通过。

最终native provider接受（2026-11-03 06:28 UTC）：P1r2实际exit0/569.484s，P3-auth-r2（完整包含P2）exit0/647.506s。P1核验500/63/437首付、邀请437返积分及218+219原退款/重复事件，source/fulfillment/grant/bucket各2、ledger5/events13，原资产和五分量账本守恒。P3核验同Customer/Subscription/Clock的第二invoice paid500、第三invoice requires_action→同invoice/PI恢复paid500；真实failed/action_required/paid三原事件投递200、未付款/付款后各4次原事件重放200，N=2第三返利receipt为payment_limit，原source/fulfillment/grant/bucket/ledger各3，金额437/500/500不增。独立provider GET、闲置D1及临时资源/订阅/付款方法/overlay清理均接受。P3首轮clean-build guard零用例与P1旧夹具失败保留，不改写。完整回执位于统一证据目录的 `stripe-native-final-referral-2-main-acceptance.json`、`stripe-native-final-recovery-auth-2-main-acceptance.json`。不证明完整SCA挑战、wall-clock scheduler、annual/trial、任意产品组合或最终版P4重跑。

历史代码检查点（2026-11-02 21:28 UTC）：读取完整性与原始事件/最新历史投影职责修正已精确接入root及冻结Stripe候选。旧代码有效反例分别复现金额完整性与原始event join失败；修正后唯一unit范围8files228case（未变七文件204+最后native24，非累计重跑），冻结候选定向types、精确10path lint、原E2E解析图helper import1/1均通过。原初始226pass/1fail及root类型检查中止记录保留，不放宽金额/身份/次数/账本断言。完整凭证见[读取完整性Task](../../../.controller/promotion/verification/payments/invoice-read-completeness.md)、[原始与当前投影模型](./payment-renewal.md#native-original-evidence-and-current-projection)。当时P2r3为RED、P2/P3真实闭环待执行；这些代码检查本身不是provider接受。后续P2r4/P3两类r3各自独立接受见[当前表](./README.md)，原失败保留。


真实P2r4主控接受（2026-11-02 21:57 UTC）：`stripe-sandbox-renewal-4` / `renewal-native-r4-20261102` 实际exit0/791.816s；构建阶段较此前慢，未放宽任何业务timeout或金融断言。后台原Coupon/Code创建与操作、首单500/63/437付款及购买500积分、原邀请waiting→credited437、同Customer/Subscription Clock挂载pending→ready、原续费invoice实际paid500与原event listener送达、原生provider-clock服务成熟返利500、重复恢复均完成。main独立authenticated GET与闲置D1核验：purchase1/paymentFacts3/referralReceipts2，source/fulfillment/grant/bucket/ledger各3，grant金额437/500/500，逐五分量账本守恒，与运行最后checkpoint逐项一致。原subscription canceled、Code inactive/used1、Coupon missing、Catalog/runtime/fixture/private能力清除，18882/18788及候选进程均空闲；Clock保留到自动过期，清理不隐含退款。完整回执 `/tmp/xsaas-promotion-final-validation-20261101/stripe-sandbox-renewal-4-main-acceptance.json`。旧P2r1/r2/r3仍RED；本轮不证明wall-clock scheduler、年度/trial或任意产品组合。P3 decline/auth随后各由r3独立接受，原r1/r2保持RED；精确范围见[当前表](./README.md)。

历史多页刷新风险与当前D1接受：原两层反例及永久hold风险仍保留于[Commerce设计审查](../../../.controller/promotion/verification/payments/commerce-design-review.md)。16操作原生修正接入后，最终54文件D1中的 `promotion-commerce-scenarios.test.ts` 已12/12通过：`PB-HISTORY-REFRESH-01` 的1页/2页Session保留原已funded承诺；`PB-HISTORY-REFRESH-NEGATIVE` 的refund/dispute/identity/cash四分支阻断尚未funded的原承诺。该六例属于原生服务+真实D1、受控provider读取，不证明远端多页GET或wall-clock scheduler；不再标为本版待验证。

| 本场景相关层 | 当前证据与边界 | 主控记录 |
| --- | --- | --- |
| 静态、unit与Vinext | 最终五域及直接依赖133文件2152pass/1skip完整通过（`unit-final-native-root-core-3` exit0/66.118s）；Vinext exit0/4.621s。原133文件2138pass/11fail/1skip为历史RED，修后186/native29/startup49及rule189分别保留、不相加。Actions生成exit0；最新root types exit2/17.662s，仅setup UI新增5诊断，lint exit1/153.464s、142项（原剩140+新增setup UI 2项），选定13诊断与383await均清除。audit已实际运行RED，见下表；不称全仓GREEN | [验证总览](./README.md)、[权威接受](../../../.controller/promotion/verification/controller.md) |
| D1 / 生成SDK | 最终核心 `integration-final-native-root-core-4` exit0/535.319s，54文件577pass/1条件skip；DCR开启时仅跳过关闭注册分支。PB-COMBINED只修Stripe秒/fixture毫秒精度，严格断言未变。原53文件exit130、四文件26pass/1fail及更早完整D1失败保留。最新canonical Client check/build/test各exit0/10.080s/4.687s/18.265s，test 13/13；历史100文件1063/2skip和Client10/10各属原版本，不视为本轮browser/provider接受 | [验证总览](./README.md)、[协调记录](../../../.controller/promotion/verification/controller.md) |
| enabled E2E | 固定native原8case逐项7pass/0fail/1mode skip。`e2e-native-final-enabled-2` 6pass1fail1skip已真实通过WELCOME验证交接与后续七期承诺；唯一REDEEM后续`e2e-native-redeem-contracts-1`在原12s/100s预算完整1/1通过68.347s，精确原Action提交见证后丢响应、原key/body与同reward恢复、staff发放及原source/grant/bucket/ledger/余额均核验。其余七项在该定向轮未选择，不新增skip覆盖；不是一次8case全绿。后六期礼包UI、下一周期CHECKIN及任意组合仍无浏览器接受 | [逐case投影](../../../.controller/promotion/verification/controller.md)、[验证总览](./README.md) |
| baseline E2E | 固定native原80case逐项74pass/0fail/6条件skip，源于原21file45pass22fail13skip以及同artifact独占auth8/8、22旧fail精准17pass4fail1目标skip、commerce4/4，最后原四AUTH/team契约修正4/4。精确原验证/邀请/失效拒绝/其他会话保留断言和预算保持；新轮未选择不覆盖旧case结果。原单轮RED不改写，不声称整轮80case全绿。四个原opt-in/default-on案例已另按原断言通过；剩6skip为部署关闭、Billing当前关闭及另一promotion模式分支，不算全部这些配置已验；enabled另有对应玩法接受 | [主控记录](../../../.controller/promotion/verification/controller.md)、`native-final-snapshot-1/browser-scenario-projection.json` |
| Stripe Sandbox / audit | 旧P1r9/P2r4/P3-decline-r3/P3-auth-r3/P4r1各自原版本的provider/native/cleanup接受保留，不继承最终native候选。现最终native P1r2/P3-auth-r2（含P2）均已独立接受。最终audit已真实exit1/101.765s，整仓566dead-code/648complexity/101clone groups/117diff risks，保留，不称通过；完整SCA、wall-clock scheduler、annual/trial及任意产品组合无新provider接受 | [验证总览](./README.md)、[主控当前记录](../../../.controller/promotion/verification/controller.md) |

## 选择案例

| ID | 角色与目标 | 配置/玩法 | 主要证据责任 |
| --- | --- | --- | --- |
| [PB-CAMPAIGN-01](#pb-campaign-01) | staff 保存、发布、激活和停止同一活动 | 草稿/版本/规则身份 | Core |
| [PB-WELCOME-01](#pb-welcome-01) | 无邀请新人得到积分与有限试用 | [一次欢迎礼包](../playbooks/welcome-gifts.md) | Engagement + Rewards |
| [PB-WELCOME-02](#pb-welcome-02) | 新人获得固定锚点有限周期礼包 | [有限周期](../playbooks/recurring-gifts.md) | Engagement + Rewards |
| [PB-WELCOME-03 / PB-BIL-13](#pb-welcome-03--pb-bil-13) | 一次100积分+试用，跨月与到期后原任务结算 | [欢迎礼包](../playbooks/welcome-gifts.md)的精确配方 | Billing + 总整合；真实D1文件3/3通过，受控时钟/测量 |
| [PB-REFERRAL-01](#pb-referral-01) | 邀请人因有效新注册得到奖励 | [邀请](../playbooks/referrals-and-rebates.md) | Engagement + Core |
| [PB-REBATE-01](#pb-rebate-01) | 邀请人的前 N 笔合格付款奖励 | [返积分](../playbooks/referrals-and-rebates.md) | Commerce + Core + Rewards |
| [PB-REDEEM-01](#pb-redeem-01) | 后台发码，独立用户兑换/重试 | [兑换码](../playbooks/redemption-codes.md) | Core + Surfaces |
| [PB-CHECKIN-01](#pb-checkin-01) | 日历/滚动领取及每笔到期 | [打卡](../playbooks/check-ins.md) | Engagement + Billing |
| [PB-DISCOUNT-01](#pb-discount-01) | 后台完成 Stripe 准备与活动绑定 | [Stripe 折扣](../playbooks/stripe-discounts.md) | Commerce + Surfaces |
| [PB-COMBINED-01](#pb-combined-01) | 欢迎礼包、现金折扣、邀请返积分同享 | 显式兼容的三个活动 | Commerce + 总整合 |
| [PB-COMBINED-02](#pb-combined-02) | 同活动打卡+兑换共享上限并真实到账 | 同 campaign 两种领取 | Core + 总整合 + Billing |
| [PB-REFUND-01](#pb-refund-01) | 退款/争议只撤回原奖励来源 | [返积分恢复](../playbooks/referrals-and-rebates.md) | Commerce + Rewards |
| [PB-ORDER-01](#pb-order-01) | 买家分辨预期和每笔实际金额 | [订单事实](../commerce/orders.md) | Commerce + Surfaces |
| [PB-ACCESS-01](#pb-access-01) | 正常角色和凭据访问各自资源 | public/admin 与个人空间 | 权限 + Surfaces |
| [PB-RECOVERY-01](#pb-recovery-01) | 原回执、唤醒和未知操作恢复 | 各玩法异常分支 | 各域 |
| [PB-COLLECTION-01](#pb-collection-01) | 收款关闭时仍查看/使用已有资产 | 本地礼包与 Billing | Billing + 总整合 |

## 按风险查覆盖

本表复用既有 PB 和领域状态矩阵，不增加另一套场景定义或测试平台。**纯规则、原生 SQL 的 SQLite 适配、真实 D1、生成 SDK→API、UI、真实 provider 是不同证据层。** 表中单测沿用 owner 报告，D1/Client结果归属上方主控日志；通过仅限实际执行的版本与断言。定向修复不抹去失败的完整运行，UI与真实provider各按具体运行/版本独立接受。逐项缺口不能由其他层的通过或 case 数量填平。

时间采样中的 t 必须分别取活动 start/end、付款截止、返利成熟、周期切点、asset expiry 或 lease/horizon，不能共用一个“到期时间”。毫秒字段检查 t−1ms/t/t+1ms；provider 秒字段先按原生 contract 换算。以下列出已定位的断言和未闭合组合，**不声称每个端点的三点或所有风险笛卡尔积均已覆盖**。

| 风险与 PB | 必须分开的边界/结果 | 纯规则与 SQLite 适配证据 | 主控 D1 / 生成Client实际证据 | UI与剩余缺口 |
| --- | --- | --- | --- | --- |
| 准入时间：CAMPAIGN/WELCOME/REDEEM/REBATE | 活动/码 `[start,end)`、注册/发布时点、冻结付款窗口与paidAt、waiting成熟各取自己的t；关新参与不重写既有资格 | [Core+Engagement](./promotion.md)有窗口、冻结条款与恢复SQL表；[Payments B1/B3](./payments.md)含排他付款截止、成熟前1ms/等于成熟 | D1-2 Core19、Engagement3、referrals7通过；生成Client两场景通过。D1-4 combined 4/4通过，含exact deadline、重复identity、原Session match、等待receipt admission及按原paidAt+wait发奖 | E2E-6 WELCOME无邀请注册/email verification、固定七个promise、首grant与重登录通过；REDEEM后台创建/发布/发码到客户原key恢复及原资产ledger通过。不声称每个端点三点UI或手册首3笔全配方已接受 |
| provider时间：DISCOUNT/RECOVERY | 活动结束、Checkout固定grace、Coupon/code截止、120秒lease与首次write后23小时horizon独立；unknown不授权换key再create | [Payments R2/R3/C1](./payments.md)报告23h和lease三点单测；D1受控provider不等于远端 | D1-8与Coupon定向分别通过；报价修复四文件16/16保持原准入/收据/cap。真实P0 one_time r9与monthly首单r1完成原资源创建/sync/recover/暂停恢复及付款 | P1r9退款/返利、P2r4续费、P3两类r3原invoice恢复、P4r1父券/子码限次及墙钟截止已独立接受，详见[当前表](./README.md)；120秒lease/23小时horizon全三点、其他商品/周期与最终root适用性仍未覆盖 |
| 日/月刷新：CHECKIN/WELCOME-02 | 日历签到用固定时区/DST，滚动从原acceptedAt；周期礼包从原anchor；quota按自身日/月window重置，不重置另一批积分expiry | [Core+Engagement](./promotion.md)日历/滚动；[权益](./entitlements.md)月末/闰日/计划；[Billing](./billing.md)calendar pure52 | Shanghai跨午夜及历史Billing-state49日/月/闰日/旧hold窗口通过；最终54文件D1另明确通过PB-BIL-12四例（UTC日/DST、Jan31闰月、订阅月周年、闰日年周年）及PB-BIL-03/04/07/10的旧hold/刷新/消费边界；Rewards七期×20逐期due前/等于due、真实Auth/Enrollment→SDK七期quantity1全部到账均通过，服务可信时间由fixture推进 | E2E-6只证明calendar/rolling当期刷新与WELCOME首grant；下一期CHECKIN、后六期礼包UI、周/月礼包及wall-clock调度仍待。P2r4另证指定monthly续费；payment_once购买积分不按续费新增或每月刷新 |
| 资产expiry：WELCOME/CHECKIN/COMBINED-02 | 每批开始/expiry独立；到期available为0且新消费拒绝；旧hold仍归原bucket；只读summary不要求写expiry流水 | [Billing PB-BA/PB-BU](./billing.md)纯边界；[权益source](./entitlements.md)due/retry原生SQL适配 | Rewards七期×20/2天包D1文件11/11：七份原source/grant/bucket、合计140、+9d/+30d为0且不复活；Auth/SDK七期quantity1逐份expiry−1/expiry/expiry+1与晚到重放通过。Shanghai两批与COMBINED-02原有到期/ledger证据保留 | exact7×20原生履约已验证，但Rewards从持久Claim/Reward起步；Auth/SDK采用quantity1和1h承诺窗口，两者不合称同一配置端到端通过。7天包/功能quota配方及时间推进的多期UI仍待 |
| 重复兑换/请求：REDEEM/RECOVERY | 同key同参原receipt、变参冲突；异key仍受业务身份与码/人/批次/campaign限制；revision不清空去重 | [Core Code/Claim](./promotion.md)、[Payments C4/R1](./payments.md)SQL/可控端口轨迹；生成批次以原staff user与大小写敏感requestKey绑定 | Core19/Client COMBINED-02原码重放与禁用后恢复、E2E-6丢回复兑换原资产通过；七期D1末期提交丢回复/晚到重放不增第八份，七期SDK不改原Enrollment/Claim/资产。P0两条首单禁用后原key恢复原Session通过 | D4真实D1覆盖100码并发同命令、冲突竞争、末子项失败全batch回滚及同key纠错；生成SDK证明丢回复读回原100码和禁用状态，后台五例已在e2e-d4-c3-main-1全部通过。50码配方、全部异key/跨域竞争组合和续费/退款命令丢响应仍待；真实原事件重复/迟到仅按P1r9与P3两类r3的已执行轨迹接受 |
| 并发：REDEEM/COMBINED/REBATE | 最后单码/批次/campaign/user/period/budget名额、同provider操作、财务receipt更新后准入；失败者零Claim/Reward/资金 | [Core](./promotion.md)、[Payments C3](./payments.md)生产SQL竞争插入；SQLite顺序注入不证明D1多session | 完整D1-2 Core19/checkout4/resources3、Billing-state49已过，包括限次竞争与PB-BIL-07当前额度竞争。最终54文件D1另接受Core码批次aggregate cap的原子守卫，以及并发第二provider scope不能为同一Enrollment建立另一award；COMBINED-02 Client仍只证明顺序cap拒绝 | UI未覆盖竞争；真实远端码使用量竞争和全部跨域交错未接受 |
| 限次N−1/N/N+1：REDEEM/DISCOUNT/REBATE | 各层限额独立；旧Enrollment用旧revision limits、Checkout用当前revision，usage跨revision共享；各自N守卫不得超额，返利按ordinal，退款不腾旧slot | [Core](./promotion.md)exact预算/上限；[Payments B1](./payments.md)首N、退款不腾slot；不宣称每维三点齐全 | Core19有N=3竞争，Client cap2受理两份后拒绝；combined首1笔配置有ordinal2拒绝/exact截止。七期D1/SDK固定7份、无第8份；P3 Stripe适配14/14中的第三invoice恢复paid只证明购买coverage/积分2→3份、20→30，不是返利N2上限；真实P0每轮Code使用1次且禁用后新请求拒绝 | P3两类r3均独立证明同原第三invoice恢复paid后返利receipt为ineligible/payment_limit、N=2保留且原3份资产不增；P4r1独立接受父cap2/子cap1及真实墙钟拒绝。首3笔完整手册资产轨迹、全部优惠端点三点/竞争组合仍未覆盖 |
| 叠加许可：WELCOME/REFERRAL/COMBINED-01 | 欢迎/注册邀请许可与付款返利/现金折扣双向许可独立；checkout只选一个现金优惠；无效显式码不降级Coupon，多自动优惠不猜优先级 | [Core+Engagement](./promotion.md)互斥/兼容；[Payments C2/B2](./payments.md)双向许可/unknown拒绝 | [联合链](./payment-combined.md)双方许可及各自拒绝分支均在D1-4 combined4/4通过；允许同享主例验证实际付款、原Session、waiting预算占用、到期发奖与原source退款。外部Stripe HTTP受控 | 欢迎+折扣+返利三者同享UI/远端完整配方与全部拒绝组合仍未覆盖；P1r9/P2r4仅接受各自指定的折扣+返积分链，不推广任意玩法兼容 |
| 产品/权益组合：WELCOME/ORDER/COLLECTION | 固定product/package/meter版本、货币、quantity和price；feature union、quota max(base)+sum(add)、credit独立；trialDays不等于付款 | [Billing](./billing.md)allocation/usage-policy pure71、calendar52；[Payments](./payments.md)expected/actual/0/null | Billing-state49已有per_unit/flat/block/多rate/quota组合；真实P0 one_time及monthly首单各用500美分/12.5%，quote/provider/native折扣63、现金437与原purchase source的500积分/ledger匹配。七期×20及quantity1 SDK另有本地证据 | P0只覆盖该临时Catalog商品/购买积分组合，不是手册30%或任意产品。E2E-6 synthetic多payment订单仍仅projection；PB-WELCOME-03/BIL-13现已真实D1证明精确100积分+功能/quota试用的授权/消费、UTC月切与到期后原任务结算。P1r9/P2r4已分别接受指定折扣+返积分及月付续费远端链；annual、Stripe试用、周期购买积分刷新和其他商品组合仍待 |
| 迟到与恢复：RECOVERY/REFUND/REBATE | 原版本/anchor/source不重选；漏唤醒、旧回执、provider未知、结束后承诺、累计退款乱序；迟到更早付款review而不静默抢slot | [Core+Engagement](./promotion.md)、[权益](./entitlements.md)、[Payments B3/B4](./payments.md)分层记录 | 七期D1/SDK原发生期与晚到重放、source15/reversal8及combined本地退款恢复通过；P3 Stripe适配D1 14/14以受控provider验证failed/action→同invoice paid、duplicate/late不重发，原Analytics stderr保留；真实P0原资源恢复/禁用后原key原Session重放通过，原事件各由listener转发200并独立核验 | P1r4的review/incomplete_history、Claim0/Reward0保留为历史RED；后续P1r9、P2r4、P3两类r3各自已独立接受。历史多页六例已在最终54文件D1通过，但远端多页GET、wall-clock scheduler及其他provider未知组合仍待，不能以scheduled返回ok或源码填缺口 |

## Stripe Sandbox证据维度

按父控 #35105 转达的用户新增授权，真实验证仅限**已核验的现有 Stripe Sandbox/test scope**，不包含live或新建Sandbox；nonovi/levefa准备来源与操作路径，zulupe统一执行。本目录只维护证据映射、不调用provider。旧有D1/SDK/UI源码中的fake transport或本轮未写provider是其原证据边界，不能替代新增Sandbox接受，也不能据此取消新增的已授权范围。

Sandbox操作在关联记录保留已核验account/test身份、实际操作入口/时间、provider request或对象/事件ID、对应本地campaign/operation/purchase/payment/source，不记录密钥或Webhook secret。订阅与一次购买分别核对原生可用入口、实际折扣/实收与本地订单/奖励；若当前Catalog没有合格一次购买定义或其UI入口，明确留缺口，不把订阅Checkout叫一次购买，不临时新建远端资源来掩盖未支持路径。

| 证据层 | 实际接受动作与关联 | 不可替代的区别 | 当前状态与责任 |
| --- | --- | --- | --- |
| 真实remote API / 运营操作 | 在核验scope执行context、prepare/create、import、bind/publish、list/detail、sync/recover、disable并关联本地operation与远端对象 | 服务直调/fake不是后台接受；每个动作需独立核对 | P0 one_time r9与monthly首单r1通过后台Coupon/Code创建、sync/recover、发布及pause/resume/禁用；两轮Code使用1次/inactive、原parent/owner及Coupon missing独立核验。import和全部异常组合不从中继承 |
| 真实买家结账 | 按已核验test scope完成原生首单，独立核对真实Checkout/Payment/Invoice与expected/actual | Session URL不等于付款；test不等于live；首单证据与后续独立运行分开 | 两条P0实际PASS：500美分×12.5%，quote/provider/native折扣63、cash437、delta0；真实购买500积分原source/fulfillment/grant/bucket/五分量ledger及禁用后原key原Session恢复通过。原订阅canceled与临时资源清理独立核验；一次购买清理不隐含退款。后续P1r9已证218+219退款及返利437撤回，P2r4已证原monthly续费500，P3两类r3已证原第三invoice/PI恢复500，各属自己的运行 |
| 实际Webhook投递 | Stripe真实事件到达接收/转发入口，保留event ID/delivery及本地原source | 远端event存在/API查询/页面完成不证明实际投递；自签payload不是Stripe投递 | 两条P0各有1个原始事件经真实listener转发200，并独立核验provider付款与本地事实/资产。P1r9另有两个原退款事件、P2r4有原续费事件、P3两类r3有原失败/paid事件listener200及独立native账本核验；不覆盖全部争议、重复/乱序矩阵 |
| 取真实event本地重放 | 从已核验scope取真实event，记录event ID、来源、入口及幂等效果 | 本地重放不等于实际Webhook delivery或买家结账 | P1r9原退款事件本地签名重放保持原来源累计冲正；P3-decline-r3四次原事件重放、auth-r3未付款四次/付款后四次重放均200且金融行不增。P0原key恢复不代替event replay；精确范围见[当前表](./README.md) |

P1r9退款/返积分、P2r4续费、P3两类r3失败后原invoice恢复及P4r1限次/墙钟到期已按各自独立回执接受；旧SOURCE/unit/受控D1不替代这些远端证据，最终迁移root也不自动继承。精确状态见[验证总览](./README.md)和[主控记录](../../../.controller/promotion/verification/controller.md)。受限本地Worker fixture按已核验Test Clock时间调用原生服务，也不证明wall-clock scheduler；当前`payment_once`包的购买积分在续费时应保留原单份，周期刷新积分需要独立商品场景。R6/R7及R8报价62对63的原失败与清理仍保留，新P0通过不改写旧运行或历史admission。

## 真实准备、时钟和关联断言

既有本地D1/SDK/E2E源码使用独立D1或隔离Wrangler状态，配置有唯一身份；受控provider端口或fake HTTP transport明确标示，不产生真实Stripe写入。新增真实Sandbox接受按上节范围单独记录，不把两者混称。SDK经过生成方法、fetch、真实注册路由、真实授权和服务；把SDK方法本身mock成结果不算Client场景。

| 准备 | 真实固定定义/声明 | 案例中的作用 |
| --- | --- | --- |
| `promotion-reference-credit-7d@1` | [包定义](../../../apps/starter/catalog/packages/promotion-reference-credit-7d/1.json) | 每包 1 个 `credits@1`，原始开始起 7 天到期 |
| `promotion-reference-credit-unit@1` | [包定义](../../../apps/starter/catalog/packages/promotion-reference-credit-unit/1.json) | 每包 1 积分，2 天到期；适合周期/过期对照 |
| `promotion-reference-trial@1` | [包定义](../../../apps/starter/catalog/packages/promotion-reference-trial/1.json) | 功能由 grant window 限时；没有自动业务 UI |
| `promotion-reference-trial-quota@1` | [包定义](../../../apps/starter/catalog/packages/promotion-reference-trial-quota/1.json) | 功能及 UTC 月 100 base quota，不是跨月整段试用累计 100 |
| `pro-monthly@1` | [商品](../../../apps/starter/catalog/products/pro-monthly/1.json) | 当前 USD 2000 分/月，quantity 上限 1，trialDays 7；真实付费案例须用已结清事实，不把试用当收款 |
| `reference.operation-meter@1` | [用量表](../../../apps/starter/catalog/meters/reference.operation-meter/1.json) | 一次操作同时需参考功能、quota 和积分；不能只准备积分就宣称可调用此操作 |
| 固定测试时钟 t0 | 各原生 service 的可信 clock/runtime | 相对业务窗口；浏览器时间不能控制 Worker 的可信时间 |

示例参考定义不是 fork 永远必须保留的品牌契约。fixture 应从 Catalog 读取金额、单位、效果和有效期；明确需要该示例但定义在 fork 被关闭/移除时，记录跳过原因并覆盖禁用路径。不要从总余额反推一份奖励，或把示例日期刚好处于运行当日作为前提。

需要穿透核对的最小身份链：

| 链 | 独立断言 |
| --- | --- |
| 注册 → 参与 | `promotion_registration.userId` 对应真实 user；首次 verifiedAt/offersJson 固定；Enrollment 固定 campaign/revision/rule、原 actor 和受益空间，claimId 可从 null 变为原 Claim |
| 参与/码/打卡 → Claim → Reward | Claim 的 actor、target、workspace、source、request 与规则相符；每个 `claimId+occurrence` 只有一份 Reward；同一次重放不增加 Claim、预算或 Reward |
| Reward → Billing | `source.kind:"promotion",rewardId` 保持原身份；Fulfillment 的 source/effect、grantId、Reward.fulfillmentIds 指向同一份发放；`billing_grant.sourceKind/sourceId` 为 promotion/原 rewardId，禁止伪造 paid purchase 或 admin 来源 |
| Grant → Bucket / Ledger | credits 的 bucket 通过 grantId 关联；按原 source、workspace、钱包/单位核对数量、startsAt、实际 expiry；各账本 delta 汇总等于 bucket 的 available/held/consumed/expired/reversed，不能只有正余额断言 |
| 购买 → 实际付款 → 返积分 | 购买/admission 的 scope/product/quantity 固定；规范化 payment 去重；receipt 绑定 enrollment、payment、provider scope、原 award、版本和 rewardId |
| UI / Client → 实际状态 | 页面/API 的 replayed、状态、数量、到期与上述源链一致；pending、credited、expired、partially_reversed、review 各按原生字段表达，未知金额保持 null |

证据采样先区分读取：后台持久事实集合纯读；客户精确资产/Entitlements summary可先恢复原购买与due grants。先保留读取前原始状态，再核对读取后的原资产；不能把按需读取推进误判为scheduler已完成。精确边界见[统一架构](../architecture.md#结构性发现与处置方向)。

上述是断言需求，精确数据库字段与键由 [Promotion schema](../../../packages/saas-server/src/modules/promotion/storage/promotion-schema.ts)、[Billing schema](../../../packages/saas-server/src/modules/billing/storage/billing-schema.ts)、[Fulfillment](../../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts)、[Ledger](../../../packages/saas-server/src/modules/billing/ledger/contracts.ts)拥有。多 effect、quota 跨周期时不能强行断言“一份包必有且只有一个 grant”。

## PB-CAMPAIGN-01

**角色/配置：** 平台 staff；任取一份已发布适用包，建立独立活动。条款、窗口、限额和 rule key 按[通用发布](../playbooks/configuration.md)。无收费价格。

| 步骤 | 预期迁移/可观察结果 | 关联断言 |
| --- | --- | --- |
| preview → createDraft → updateDraft | 草稿保存，draftVersion 前进；预览不发奖 | 原草稿与版本，Claim/Reward 数量仍零 |
| 两个同 expectedVersion 发布 | 只有一个不可变 revision 获胜 | activeRevision 指向唯一 revision；失败无 orphan、无错误版本前进 |
| 发布 → active → paused → active | 发布与激活分开，暂停仅停止新准入 | 当前状态和原 revision 均保留；旧回执查询正常 |
| active/paused → ended；尝试重新 active | ended 为终态，返回原生拒绝 | 没有新 Claim/Reward；发布 SQL 失败也不留下半更新指针 |
| 改奖励 vs 改同 key 的打卡模式/时区/间隔 | 奖励可新 revision；稳定业务身份不能改口径重领 | 已发布记录不可变，原唯一身份不包含 revision |

**实际证据：** [campaign policy](../../../packages/saas-server/src/modules/promotion/campaigns/policy.test.ts)、[checkout发布](../../../packages/saas-server/src/modules/promotion/campaigns/checkout.test.ts)的pure/SQL边界见[Core矩阵](./promotion.md)；主控完整D1-2中[Core D1](../../../tests/integration/promotion-core.test.ts)19例通过，含发布竞争/回滚。主控定向中[生成Client场景](../../../tests/integration/promotion-scenarios.test.ts)两例通过，其中admin SDK实际创建/发布/激活并结束活动。**边界：** owner先前报告“未运行”是其个人执行范围；后台UI仍未执行，部分规则通过不等于本节所有配置端点组合已接受。

## PB-WELCOME-01

**角色/配置：** 无推荐候选的新用户 U 与其个人空间；两个独立 campaign，分别配置 credit-7d 数量 100、trial 数量 1/window 604800 秒，所有命中的默认与邀请组合参数明确。功能+月 quota 是同 ID 的备选分支；无收费商品/Stripe 试用创建。

Enrollment固定原资格但不预留奖励；表中成功路径以Core首Claim受理为前提。首Claim可因共享计数/预算永久拒绝，不能把Enrollment存在当作Claim成功或到账；旧revision limits与跨revision共享usage仍按[统一架构](../architecture.md#结构性发现与处置方向)处理。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| 注册但未验证 | 有真实 registration，无欢迎资产 | candidate/referrer 为空；密码/Passkey/Google 来源分别保留 |
| 首次可信验证 | 固定 t0 和当时 offer revision，接纳个人奖励 | 原 enrollment→claim→reward→Billing；积分量从包 amount×quantity 导出，实际 expiry=t0+7 天 |
| 试用发放 | 7 天参考功能；quota 分支按实际 UTC 月切窗 | 效果指向固定 entitlement，窗口结束不再授权；跨月不宣称整段仅100 |
| 重复验证/已有 Google 登录/会话刷新 | 不重入、不重发 | registration、t0、快照、Claim/Reward/Grant/source 数量与身份不变 |
| 另一账号/切换团队查询 | 仍只见自己的个人资产 | 客户投影不泄露另一 actor/受益空间和 provider 内部信息 |

**实际证据：** 主控完整D1-2中[Auth/referrals D1](../../../tests/integration/promotion-referrals.test.ts)7例、[Engagement D1](../../../tests/integration/promotion-engagement.test.ts)3例、[Billing source D1](../../../tests/integration/promotion-billing-source.test.ts)15例通过。主控 `integration-welcome-seven-sdk-1.log` 的[生成Client场景](../../../tests/integration/promotion-scenarios.test.ts)文件2/2通过：真实native account/首次验证batch、无邀请归因、遗漏唤醒恢复、单一Enrollment/Core Claim→原七期quantity1与1h承诺窗口，逐份原生资产/到期/ledger及晚到后SDK持久进度7均通过。首期通过SDK管理操作发出，后六期以fixture可信时间调用原生Rewards服务，再由SDK读取结果；这不是七期浏览器流程或本例一次100积分+功能试用的原样执行。enabled E2E-6精确用例 `PB-WELCOME-01/02: first verification without a referral fixes seven daily promises once` 通过：无邀请注册与email verification后固定七个原始每日承诺，产生第一份grant，并在重新登录后读取原进度。**边界：** E2E-6只证明无邀请首次验证、承诺固定、首份grant和重登录；全部七期另由上面的原生服务/SDK证明，不代替exact100积分、功能/quota配方。其他Auth入口及双受益人全链仍需对应证据，见[Engagement Task](../../../.controller/promotion/verification/engagement.md)、[权益矩阵](./entitlements.md)。

## PB-WELCOME-03 / PB-BIL-13

这是PB-WELCOME-01一次礼包的精确配方与消费轨迹。管理员经生成SDK配置七天单位积分包×100、独立七天功能+UTC月基础额度100；第三个同类试用仅作为兄弟来源与基础额度取max的对照。无邀请注册、首次验证、Enrollment/Core和默认Rewards生成原资产，不seed成功Claim/Reward/Grant。

| 状态/动作 | 必须核对的结果 |
| --- | --- |
| 只有积分 / quota全部预留 / credit全部预留 | 分别拒绝缺feature/quota/credit的新工作；无operation与资产副作用 |
| 原月任务预留4并启动，另外消费90，再发同类base100 | 总额度仍100，available6/held4/consumed90；原分配只来自积分来源和主试用原月bucket |
| UTC月切−1/正点/+1，七天expiry−1/正点/+1 | 新月quota独立100，积分expiry不刷新；到期后新操作拒绝，重试/验证不产生新寿命或来源 |
| 到期后旧执行collector确认实际2并重复commit | 原积分consumed93/expired7、原月quota consumed92/expired8；仅原两bucket结算，不借新月或兄弟source；五分量与ledger一致 |
| 客户/外人查询 | 原operation与进度可安全读取；SDK使用实际当前时钟，未来fixture资产显示scheduled；无内部actor/request/evidence泄露，外人目标403 |

**实际执行通过：** 单文件增量已精确合入root与候选，原两案例/helpers保持。主控 `integration-welcome-trial-usage-main-1.log/result.json` 实际exit0，40.269s outer /29.84s Vitest，文件3/3通过、0skip；本例1122ms，原联合例与七期例也通过。新增精确标题引用本PB编号，走真实D1/native Auth与权益资产，全部上述断言通过。可信fixture时钟与受控执行测量不证明真实业务作业、浏览器、Stripe或wall-clock调度。本增量晚于lint27/typecheck26/unit24，仍须随最终候选完整检查；后续接线见[主控](../../../.controller/promotion/verification/controller.md)。

## PB-WELCOME-02

**角色/配置：** 无邀请新人 U；[有限周期手册](../playbooks/recurring-gifts.md)的 credit-unit@1 ×20，day/every1/occurrences7/endsAfterSeconds604800，每期 window172800。Enrollment只固定资格；一次成功Claim才预留七期预算，首Claim仍可能因名额/预算永久拒绝，不是七次新参与。周四次/月三次是同案例参数化分支。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| t0 首次验证并受理 | 一份计划、七个稳定 occurrence | 全部固定原 revision/package/target；成本等于各期合计 |
| t0、t0+1 天逐期恢复 | 只把已到开始的 Reward 发放，未来仍 pending | 各期 source 不同且稳定，不提前成为140可花余额 |
| 漏期，t0+10 天恢复 | 原发生期与每笔2天到期保持；不复活 | 可用余额0，历史仍能读到七期，重复 recover 不多发 |
| 活动新 revision/暂停/结束/关闭新参与 | 原参与计划继续兑现 | startsAt/expiry/occurrence/原包不变；旧参与不重新选择 latest |
| 周/月/闰日分支 | 原始锚点、有限上限、终点独立 | 月末截短不漂移，最后一笔资产可晚于发放截止；第八次不出现 |

**七期×20 D1已执行：** [promotion-rewards.test.ts](../../../tests/integration/promotion-rewards.test.ts)精确用例 `PB-WELCOME-02: exact seven daily grants of twenty keep their original windows through late recovery` 包含在 `integration-rewards-seven-periods-2.log` 的11/11通过中。它从已持久Claim/Reward开始，以合成1积分/2天包每期quantity20验证七个due前/等于due、各自原source/Fulfillment/Grant/Bucket、两天expiry、总发放140/同时最多40可用、末期提交丢回复后恢复，以及+9d/+30d可用0、不改原资产账本、不出现第八份。首轮fixture多行insert超D1参数限制的失败仍保留；不是业务断言已通过。

**真实native Auth/Enrollment→七期已执行：** [promotion-scenarios.test.ts](../../../tests/integration/promotion-scenarios.test.ts)精确用例 `PB-WELCOME-01/PB-WELCOME-02: admin configures finite gifts; verification without referral fixes the original schedule` 在 `integration-welcome-seven-sdk-1.log` 文件2/2通过；真实Catalog包、每日七期quantity1/1h承诺窗口，Admin SDK配置/发布、native注册/首次验证、单一Enrollment/Core Claim、全部七份原生资产及expiry−1/expiry/expiry+1、+8d/+30d重放后原身份/ledger不变、SDK进度planned7/succeeded7/pending0/nextStartsAt null。服务fixture推进可信时间并调用原生发放，不是浏览器或wall-clock scheduler；此例也不是quantity20配方。

**浏览器与剩余缺口：** E2E-6精确用例 `PB-WELCOME-01/02: first verification without a referral fixes seven daily promises once` 仍只覆盖无邀请signup/email verification、七个原始承诺、首grant及重登录。七期×20原生履约已有D1证据，但本手册完整配置经真实注册至全部七期的同一条链、后六期UI、周四次/月三次、生产调度仍分别待验；不能把上述不同配置拼作一次端到端接受。精确规划/窗口语义仍由[planner](../../../packages/saas-server/src/modules/promotion/rewards/planning.test.ts)和[权益矩阵](./entitlements.md)拥有。

## PB-REFERRAL-01

**角色/配置：** 已验证邀请人 R、新用户 U、各自个人空间；[邀请注册](../playbooks/referrals-and-rebates.md) credit-7d ×100；U 可同时命中 PB-WELCOME-01，双方 permits 明确。无现金购买。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| U 访问 R 的 /r/[code]，再真实注册 | 链接候选转持久归因，候选本身不发奖 | account+registration 同批；真实 referrer/原个人空间固定 |
| U 首次验证 | actor=U、奖励受益者=R；欢迎包受益者=U | 分别核对 Enrollment/Claim/Reward/source，不能把所有受益者强设为 actor |
| U 登录/换链接/重复验证 | 不改绑，不再次奖励 | 固定注册身份与原回执，邀请计数与到账计数分开 |
| 无邀请码/不兼容组合 | 默认礼包仍可参与，邀请按策略不接纳 | 不伪造邀请码兜底；不允许组合时没有第二份奖励 |

**实际证据：** [referral unit](../../../packages/saas-server/src/modules/promotion/referrals/tests/referrals.test.ts)、[onboarding selector](../../../packages/saas-server/src/modules/promotion/onboarding/policy.test.ts)见[Core+Engagement矩阵](./promotion.md)；主控完整D1-2中referrals7/Engagement3通过。**边界：** [分享注册E2E](../../../apps/starter/tests/e2e/promotion-referrals.test.ts)只写分享归因/首次验证，邀请码为seed，不证明运营配置或邀请奖励到账；浏览器未执行，双受益人完整资产链及完整组合拒绝仍需独立闭环。

## PB-REBATE-01

**角色/配置：** R 推荐 U；U 个人空间的可信付款。采用[完整返积分配置](../playbooks/referrals-and-rebates.md)：前3笔、付款窗口90天、等待7天、pro-monthly@1、每10 USD分返1单位/单笔上限1000、默认不与现金优惠同享。金额例子是明确的测试付款事实，绝不伪装实际记录。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| t0 验证 | 保存冻结邀请付款条款，不立刻发三份积分 | paymentsUntil=t0+90天；独立 campaign.endsAt |
| 完整合格付款 → reconcile | waiting，固定 ordinal/原award；7天后 eligible | canonical payment 去重；完整历史、金额、币种、账户/模式和产品版本全部吻合 |
| eligible → Core fact admission → Rewards | 只授权当前持久 receipt 对应的原奖励 | factAuthorization 的 receiptIdentity/version 与 D1 同批守卫；receipt被更新为review时不得留下新资金 |
| 第4笔、零现金、窗口端点 | 原生 ineligible；unknown 保留review | 不从标价补金额；startsAt包含、paymentsUntil排除；重复通知不重复计笔 |
| 旧规则改版/暂停或迟到更早付款 | 继续原条款或进入明确review | late_payment_order不静默重排已承诺ordinal；user cap计actor不等于邀请人累计cap |

以手册的1999分实收示例，原应返199单位，由原生整数规则裁决；商品标价与实际现金不是一个字段。[payment policy](../../../packages/saas-server/src/modules/promotion/referral-payments/policy.test.ts)、[service](../../../packages/saas-server/src/modules/promotion/referral-payments/service.test.ts)、[runtime](../../../packages/saas-server/src/modules/promotion/referral-payments/recovery.test.ts)提供pure/受控端口证据；主控完整D1-2中[D1 receipt](../../../tests/integration/promotion-referral-payments.test.ts)3例通过，范围是CAS/provider pinning，不自动覆盖支付→Billing全链。[联合链](./payment-combined.md)首1笔配置的重复canonical付款/ordinal2拒绝/exact截止/混合商品review分支及D1-4全链均已通过；D1-6再次在默认分片全量通过，仍不是手册首3笔全部到账轨迹。原D1-3 `unknown_amount` 后waiting admission失败的根因为持久 `admissionAttempted=false` 未被后续合法award推进；修复后D1-4和D1-6验证状态推进、预算与真实due时间。预期始终为waiting先占预算，Reward仅在原paidAt+wait后发放；未放松金额或时间断言。初始hold与首N乱序仍由Core/Commerce/Rewards矩阵记录。该D1证据不代表远端；P1r9、P2r4与P3两类r3的独立provider接受及限制见下段。

**历史失败与当前操作边界：** 主控P1r4已实际付款（63折扣/437现金）、原事件200并获得购买500积分，但history仍在sessions、返利receipt为review/incomplete_history、Claim0/Reward0，未达到waiting/credited或任何退款；原r4是返利流程失败，不能改本表waiting预期来接受。后续P1r9已独立接受waiting→credited437及218+219全退款的原来源撤回；P2r4另有原月付续费500与第二返利500。P3两类r3恢复第三笔500后均为ineligible/payment_limit，N=2保留且既有3份资产/ledger不增；这些指定配方不替代本页首3笔/7天等待全轨迹，也不继承到最终root。Enrollment不占预算，证据充分后成功首Claim才预留原奖励；waiting路径仍不得早于原paidAt+wait发放。生产付款事实入口不直接完成返利，scheduler有界推进历史，单次scheduled返回ok/调用次数不证明完整覆盖paidAt。沿原买家、扫描会话、receipt与原Claim核对，后续推进方向见[统一架构](../architecture.md#成交到返利成功未完成与恢复)，实际接受见[主控总览](./README.md)。

## PB-REDEEM-01

**角色/配置：** 管理员 A、普通用户 U，独立会话；[兑换活动](../playbooks/redemption-codes.md)与真实单码/批次限制，credit-7d ×100；无收费商品。

| 步骤 | UI / Client 的预期 | 独立状态断言 |
| --- | --- | --- |
| A 保存/发布/激活活动，生成批次 | 后台实际执行，不以 seed 冒充配置流程 | campaign/revision/rule、Batch、Code持久且窗口匹配 |
| U 输入实际码+固定requestKey | 受理/展示原Reward，允许先pending | codeId→Claim→Reward→Fulfillment→Grant→Bucket/Ledger 全链匹配 |
| 同请求再提交/刷新恢复 | replayed=true，原rewardId保持 | 同一名额和原 source 只记一次；授予量100不是新加100 |
| 码/批次停用后原请求重放 | 仍取回原结果，新请求受限制 | 历史保留，不释放已占次数，不创建新Reward |
| 最后一个码/不同码共用批次最后名额 | 真实D1最多一个新准入 | 失败者无Claim/Reward/资金；批次上限不被码数量放大 |

未用码只固定campaign/rule，不锁revision；createBatch无幂等requestKey，每次调用新生成，响应未知不得自动重试，应先list核对原批次；客户兑换才沿原code/requestKey重放。**实际证据：** 主控完整D1-2中[Core D1](../../../tests/integration/promotion-core.test.ts)19例通过，含N=3同key六并发只计一次、异key推进到N−1、最后两竞争者一胜一拒及原身份/预算约束；[注册路由D1](../../../tests/integration/promotion-api.test.ts)2例在主控定向通过，手写fetch不冒充generated SDK。[生成Client](../../../tests/integration/promotion-scenarios.test.ts)PB-COMBINED-02亦通过admin发码/public兑换、禁用后原请求重放与真实Billing链；[权限](./permissions.md)18例通过其正常角色/个人归属/历史读取。**enabled E2E-6通过：** `PB-REDEEM-01: configures and publishes in admin UI, replays a lost customer reply, then proves original credits` 完成后台创建/发布/生成码，客户丢回复后以原key重放，并核对原Claim/Reward/Fulfillment/Grant/Bucket/Ledger、expiry及没有购买记录。E2E-3的drawer超时及后续失败轮次仍由[验证总览](./README.md)保留。此通过仅限该fixture；独立50码配方及所有并发/异key组合未原样执行，后台retry不等于scheduler wall clock运行。

## PB-CHECKIN-01

**角色/配置：** 已验证U；独立campaign，credit-7d ×20；[自然日配置](../playbooks/check-ins.md)上海时区/userClaims30/userPeriodClaims1。滚动86400秒作为独立活动分支，不能改同rule key重置资格。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| getStatus → claim | 预览不预留，受理后原Claim/Reward | 周期、source/request由服务端产生，目标为U个人空间 |
| 同日重放 → 下一个当地日 | 同日不重复，新日才新准入 | timezone/DST不由用户设置改变；revision不入去重身份 |
| 滚动：原受理+86400秒前/等于边界 | 前者原回执/等待，后者新一期 | 并发最近Claim/previousClaimId同D1守卫；到账延迟不移动等待起点 |
| 两天分别到账20，第一笔满7天 | 每笔保持原expiry；只到期应到期的一笔 | 通过两个rewardId/source/grant/bucket区分，不把总余额40作为唯一证明 |
| 发放失败或错过多天 | 原受理仍占一次，恢复原reward；不补多份打卡 | 无额外Claim/预算占用，无恢复起算的新寿命 |

**实际证据：** [period unit](../../../packages/saas-server/src/modules/promotion/check-ins/period.test.ts)、[service unit](../../../packages/saas-server/src/modules/promotion/check-ins/service.test.ts)与[Core D1](../../../tests/integration/promotion-core.test.ts)边界见[Promotion矩阵](./promotion.md)；主控Core19已过。[生成Client场景](../../../tests/integration/promotion-scenarios.test.ts)两例定向通过，其签到仅UTC当天一次/重放与独立兑换资产。[Billing](./billing.md)PB-BIL-03包含跨首批到期的预留结算，已包含在49例通过内，但不是从签到开始。**enabled E2E-6有限通过：** `PB-CHECKIN-01: one accepted period and next eligibility survive refresh` 的calendar (`rolling=false`)与rolling (`rolling=true`)两个用例均通过，确认当期领取后刷新仍显示原记录与next eligibility。它们没有推进可信时间或领取下一期，也不验证多期到期资产链。

**Shanghai实际D1通过：** 主控 `integration-repairs-1.log` 中[promotion-check-ins.test.ts](../../../tests/integration/promotion-check-ins.test.ts)1/1通过。精确标题 `PB-CHECKIN-01: Shanghai midnight admits two assets; each expires at its own boundary and retries cannot revive either` 从2026-11-01上海23:59:59.999到11月2日00:00:00.000，真实Check-ins→Core→Rewards→Billing两份source/Fulfillment/Grant/Bucket各20；原开始+2天的相邻毫秒到期、40→20→0、retry不复活/不增身份、过期新消费拒绝及逐桶ledger守恒均通过。原始bucket分量与时间过滤available分别断言。**边界：** 活动/账号直接D1 fixture，包/钱包为注入合成Catalog（1积分/2天），不是手册已发布7天参考包、SDK/UI配置或业务meter计价。E2E-6只覆盖calendar/rolling当期领取后的刷新；下一周期到真实资产链仍待验。

## PB-DISCOUNT-01

**角色/配置：** staff A；同[黑五配方](../playbooks/stripe-discounts.md)，3000基点、once、真实匹配Product、同scope test provider。Coupon cap/deadline与子码限制兼容。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| 读取原生context | 只读账户/模式，商品与同scope Coupon可选 | scope来自凭据，完整性/warnings保留；context失败时不能提交写操作 |
| 保存未绑定草稿 | 获得真实campaignId | 无哨兵operationId；草稿可省略checkoutDiscount，发布前必须补齐 |
| prepare/create Coupon，再Code | 固定目标revision/key/request，实际对象精确核验 | local operation/provider ID区分，父子关系与原provider幂等键持久 |
| ready → 绑定 → publish/activate | 只有准确目标版本、已核验资源可用 | 草稿版本与发布revision分开；失败不把不完整资源当ready |
| 买家输入码或独立自动优惠 | 一个购买只采用一个优惠 | 用PromotionCode ID保留限制；无效显式码不回退自动，多合格自动规则ambiguous |
| 超时/停用/漂移 | 原operation恢复或needs_attention，不换键 | disabled intent先阻断新采用，历史Discount仍保留 |

**已实现源码：** [只读context](../../../packages/saas-server/src/modules/promotion/discounts/resources/context.ts)、[资源表单](../../../packages/saas-admin/src/features/promotions/_components/stripe-resource-form.tsx)。**实际证据：** [资源生命周期](../../../packages/saas-server/src/modules/promotion/discounts/resources/service.test.ts)、[SDK fake transport/context](../../../packages/saas-server/src/modules/promotion/discounts/resources/stripe.test.ts)、[后台forms](../../../packages/saas-admin/src/features/promotions/_tests/forms.test.tsx)的owner范围见[Payments](./payments.md)；D1-8默认全量与Coupon expanded-read定向通过，仍与真实provider分层。enabled E2E-6精确用例 `PB-DISCOUNT-01: failed context load leaves prepare/create unavailable and stores no operation` 通过，证明上下文失败时禁写且不存operation。

**真实Sandbox首单已通过：** [promotion-sandbox.test.ts](../../../apps/starter/tests/e2e/promotion-sandbox.test.ts)精确用例 `PB-DISCOUNT-SANDBOX-01: admin Coupon/Code and native one-time or subscription Checkout retain original payment and recovery identities` 在 `stripe-sandbox-one-time-9.log` 与 `stripe-sandbox-subscription-1.log` 分别exit0。后台创建/sync/recover/发布/pause-resume→真实Hosted Checkout付款→原事件转发200→原购买500积分及五分量ledger→禁用后新请求拒绝、原key恢复原Session均通过。两次均为500美分×12.5%，quote/provider/native折扣63、现金437、差额0；monthly只验证第一张账单，包积分仍为`payment_once`。原Code使用1次/inactive、Coupon missing、临时Catalog/runtime移除及原订阅取消有独立清理回执。

这不等于本页30%/100次黑五配方、自动优惠、import、远端cap/expiry三点或任意产品组合均通过。R6/R7及R8报价差1的原失败仍保留；后续P1r9、P2r4、P3两类r3、P4r1已分别独立接受指定返利/退款、月付续费、同invoice恢复、限次/墙钟到期，不能扩展为上述全部配方或最终root的provider接受；完整接受与私有回执位置见[验证总览](./README.md)和[主控记录](../../../.controller/promotion/verification/controller.md)。

## PB-COMBINED-01

**角色/配置：** staff A、邀请人R、新人买家U；三个独立campaign：PB-WELCOME-01；PB-REBATE-01的`combinesWithDiscount:true`变体；PB-DISCOUNT-01。默认欢迎/邀请/折扣的相关`combinesWithReferral`均允许。pro-monthly@1的当前基准价2000分，使用30%优惠，提供一笔完整的1400分合格现金付款fixture，无税/credit/退款；不得凭预计价制造现金事实。

| 步骤 | 预期结果 | 必须连起来的身份/数量 |
| --- | --- | --- |
| U沿R链接注册和验证 | U欢迎资产，R冻结返积分参与 | 同registration分出各自target，欢迎积分不当成付款来源 |
| U采用折扣并付款 | expected discount600、totalBeforeTax1400；actual独立确认 | admission→purchase→规范化payment/Discount；零元或unknown分支另判 |
| 原等待期满 | 按允许同享的实际1400分计奖 | R原应返140单位，固定receipt→Claim/Reward→Billing source；U的welcome100独立 |
| 重复事件/新revision/恢复 | 不新增第二笔付款或返利；原source不变 | 不把U赠送、R返利和商品付费资产混成一个总金额 |
| 任一侧关闭组合许可 | 依据实际组合条款拒绝/排除返利 | 不强行把默认不兼容玩法串成成功链，折扣和返利双向许可均需证明 |

`pro-monthly@1`含trialDays7；测试明确提供可信已结清付款与coverage，不能把试用当已收1400分。[Commerce联合报告](./payment-combined.md)及[source](../../../tests/integration/promotion-commerce-scenarios.test.ts)用当前Catalog商品/显式积分包、30%优惠、welcome100、首1笔返利、90天付款窗/7天等待/每10分1包；外部Stripe HTTP合成，内部服务/D1真实。**实际执行：** D1-2保留originalSession comparison provenance缺口；D1-3的originalSession `comparison: match`已通过，另有两项失败：较早 `unknown_amount` receipt的 `admissionAttempted=false` 未被后续合法award推进，以及Stripe退款fixture exact-scan次数断言不符。修复后 `integration-receipt-and-cms-fixed.log` combined4/4通过；`integration-4.log`及最新默认分片 `integration-6-default.log` 均复验通过：原Session match、许可/拒绝分支、付款fact→Core admission→原due reward→Billing source及部分/全额退款按原断言通过。此source用首1笔配置；不代表手册首3笔全边界，也不是SDK/UI或真实Sandbox付款证据。

## PB-COMBINED-02

**角色/配置：** staff A、普通用户U、另一用户V；与[实际生成 Client 源码](../../../tests/integration/promotion-scenarios.test.ts)一致，从当前 Catalog 选择单一 `explicit_grant/payment_once/after_days` 且包到期至少1天的积分包，记每包量为 k。兑换 quantity2/budget2/承诺窗口3600秒，UTC签到 quantity1/budget1/窗口7200秒；campaignClaims2/userClaims2/userPeriodClaims1/budgetUnits3；批次生成2码、批次cap2、每码cap1。两规则共享总数和预算，不能各自另占3。本fixture分别通过grant断言原窗口截止的1小时/2小时到期，不把窗口字段普遍等同包到期规则。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| admin Client配置/发布/激活并生成码 | 真实注册API写入同一campaign两个规则 | native schema通过，两种准入共用usage |
| public Client兑换和签到 | 两个Claim、各一份pending Reward，累计3成本 | 同campaign/user，rule/source不同；重放不额外占用 |
| active时U用第二未用码作第三次领取，V新签到 | 两者均为limit_reached | 第二码/批次自身仍有容量，活动共享cap已满；拒绝后无第三份资金 |
| 结束活动并禁用批次，再重放 | U取回原两份，V新签到仍拒绝 | 原rewardId保持，最终Claim仍2 |
| admin Client真实Rewards/Billing发放与重复retry | U共得3k积分，原来源分别2k/k | 两份Fulfillment/Grant、原source/package/quantity/window精确匹配；重复retry返回原fulfillmentIds |
| 收款关闭时客户查询 | 原grants和3k余额可读，V奖励为空 | `summary.enabled=false`不等于资产为空；不向V暴露U的奖励 |
| 原生Ledger消费k、推进至最后expiry，再新消费 | 先从较早到期的兑换桶消费k，最终available0/held0/consumed k，新消费insufficient_balance | 每桶五分量和各ledger delta匹配原grant量；Claim仍2 |

**实际证据/边界：** 主控 `integration-main-focused.log` 中上述generated Client场景通过；无合格Catalog配方时才条件skip，本次两场景均通过。`scenario-meter`仅为可信Ledger命令的合成业务关联，不是发布业务meter或feature/quota授权证明。reserve/commit与完整UI仍需相应证据；共享限制竞争见[Core](./promotion.md)，真实usage/预留结算见[Billing](./billing.md)，不要把本例顺序拒绝称为并发。

## PB-REFUND-01

**角色/配置：** PB-REBATE-01/COMBINED-01同一R/U/原付款与原reward；另给R一份独立来源资产作隔离对照。退款/争议是明确标记的测试事实，无真实provider写入。

| 轨迹 | 预期结果 | 关联断言 |
| --- | --- | --- |
| reward未发，部分退款或事实待核对 | 初始hold/阻塞先持久，不能被并发dispatch抢跑 | 没有新可花grant；receipt版本与Core准入守卫一致，hold_pending是实际持久信号而非UI状态 |
| 已发，累计部分退款 | 按原award累计撤回 | 1999→1500合格分例保留150/累计撤49；只扣原source可用部分 |
| 重复/乱序较小累计通知 | 不重复扣，不回退高水位 | 原reversal receipt/request/evidence稳定，原bucket与ledger相等 |
| 全额退款/争议 | 原来源撤回或review，按证据裁决 | held/consumed/unrecovered保留，不拿另一个reward填缺口；不能承诺总能全追回 |
| 与消费/取消/恢复竞争 | 无负余额、无已撤回资产复活 | 原startsAt/expiry/quantity不变，源receipt终态继续生效 |

**实际证据：** 主控完整D1-2中[原source撤回D1](../../../tests/integration/promotion-reversal.test.ts)8例、[Billing source](../../../tests/integration/promotion-billing-source.test.ts)15例通过；[Rewards D1](../../../tests/integration/promotion-rewards.test.ts)v2来源范围修复由D1-3通过，10/10。Billing fulfillment退款fact与Stripe adapter退款例在integration-4定向及D1-6默认全量复验通过。**边界：** Commerce联合source的original award/refund顺序与累计source撤回为真实本地D1，provider传输受控；这些本地D1本身不证明远端。P1r9另有真实退款事件listener200与独立原来源撤回，P2r4/P3两类r3另有各自续费/恢复接受；不把它们视为本地D1版本或全部UI/Webhook矩阵通过。

**当前接受与限制：** R2已把返利决定的成功接受、原来源永久停发及必要Reward恢复标记放入同一D1 batch，`integration-r2-main-1`六文件55/55通过。对已有原Claim/Reward，接受E先于新funding F提交时，旧worker不能新增该来源资产；原政策计算的正撤回量和review沿同一接受边界关闭来源。provider观察本身不是E，F先提交的资产仍由后续原来源累计冲正，已预留/消费/过期造成的不足保持review，不能宣称现有余额原子冻结。source hold永久停止未发效果且没有unhold，普通retry不保证剩余发放；真实Stripe退款已由P1r9独立接受218+219累计437、购买500与返利437原来源全部撤回且重放不增金融行；该固定版本不继承为最终迁移root接受，其他争议/并发/不足分支仍保留自己的证据边界。完整边界见[统一架构](../architecture.md#r2选定边界接受决定与原来源停发)。

## PB-ORDER-01

**角色/配置：** 已授权买家U，自己的purchase；PB-DISCOUNT-01初单优惠，随后订阅续费。商品价、税、credit、现金分别取固定预期或明确的测试provider事实。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| 有expected但付款明细尚缺 | 初单预期存在，actual不猜 | orderFacts.expected与payments独立；未知保留null/unrecorded |
| 首次完整付款 | expected与actual按原会话可比 | gross/discount/totalBeforeTax与cash/tax/credit各字段不混淆 |
| 续费、重复/退款观察 | 每个canonical payment一条；同笔观察合并 | 续费not_comparable，不能与首单相加后称“订单总实付” |
| 真零优惠/零现金 vs unknown | known zero保留0，unknown保留null | discountState none/applied/review/unrecorded准确 |
| 客户订单UI | 只用已授权安全orderFacts | 不泄露原始事件/customer身份；UI数值对应独立D1快照 |

**实际证据与源码：** [订单selector](../../../packages/saas-server/src/modules/billing/commerce/orders/selector.test.ts)、[契约/投影](../commerce/orders.md)定义expected/每笔actual；D1-8默认全量85文件通过，含payment facts、legacy billing及Stripe adapter。PB-COMBINED-01原Session `comparison: match`也通过。浏览器用[合成持久fixture](../../../apps/starter/tests/e2e/promotion-order-fixture.ts)写预期优惠、首笔现金、续费零优惠、unrecorded、隐私/他人隔离及同purchase两payment；enabled E2E-6精确用例 `PB-ORDER-01: renders expected and each actual payment from persisted synthetic facts, privately` 通过。此一例只验证合成持久事实→projection→UI，不代替真实provider采集或收款；完整false baseline-3已为199通过/11条件跳过/0失败，历史失败仍由[验证总览](./README.md)保留。另有P0 one_time r9与monthly首单r1的真实provider/native金额及客户资产/订单展示通过（500/63/437），不替代合成多payment中的续费、unknown和隐私分支，其本身不证明真实续费；P2r4及P3两类r3另分别接受指定原订阅续费和同原invoice/PI恢复500、原事件重放及账本守恒，不证明全部订单UI分支、完整SCA或最终迁移root适用性。 [billing-fulfillment-stripe.test.ts](../../../tests/integration/billing-fulfillment-stripe.test.ts)的P3两类 `$type occupies no coverage or grant before the same third invoice recovers` 在 `integration-stripe-p3-main-1.log` 文件14/14通过：failed/pending无新增paid fact/grant，原invoice paid后仅新增一次coverage/积分；duplicate/late不回退。外部provider受控，原Analytics projection stderr保留，不证明Analytics、真实SCA或返利N2链。

## PB-ACCESS-01

**角色/配置：** anonymous、普通个人U/另一用户V、team credential、staff只读/写凭据；使用正常scope/audience与实时成员/角色服务，定义见[公开契约](../../../packages/saas-server/src/contracts/public/promotion.ts)和[独立admin契约](../../../packages/saas-server/src/contracts/admin/promotion.ts)。

| 正常授权流程 | 预期结果 | 独立断言 |
| --- | --- | --- |
| U读取/领取自己的个人奖励 | 需适当scope、已验证/未封禁、个人owner有效 | 返回仅自己的安全投影，目标不可由请求指定 |
| team audience用于account-only；缺scope或anonymous | 按正常权限声明拒绝 | 不进入mutation，不产生Claim/Reward/DB资金 |
| staff只读 vs 写、普通用户admin入口 | 匹配各操作权限 | UI与服务/API分别验证，隐藏菜单不算授权证明 |
| 已有凭据后正常角色/成员状态变更 | 使用实时权限决定后续动作 | 旧token不是永久授权；历史asset不被直接改写 |
| 改查询账号/复用他人分页cursor | 保持原授权资源边界或拒绝 | 无跨受益人历史，无provider/request/source敏感字段 |

**实际证据：** 主控[注册路由D1](../../../tests/integration/promotion-api.test.ts)2例、[权限矩阵](./permissions.md)PB-PERM-01…06共18例已通过，对应正常scope/audience/live角色与客户归属；[customer actor](../../../packages/saas-server/src/modules/promotion/customer/actor.test.ts)、[service](../../../packages/saas-server/src/modules/promotion/customer/service.test.ts)和owner操作声明32例另保留各自层。enabled E2E-6精确用例 `PB-ACCESS-01: independent ordinary accounts retain personal history and cannot enter operations` 通过，仍是本配置/角色组合下的有限浏览器证据。**缺口：** 完整角色/凭据矩阵、其他UI动作、完整OAuth/MCP会话仍未接受，API-key或本轮OAuth文件18例不能替代。文档owner本人未运行权限测试。

## PB-RECOVERY-01

这个ID贯穿所有玩法但保留独立轨迹，不用一个“重试成功”断言覆盖不同持久边界。

| 轨迹/角色 | 固定数据与动作 | 必须保持 |
| --- | --- | --- |
| 新人丢唤醒 / U | 注册、验证已提交，空间暂不可用，之后recover | 原verifiedAt/offers/enrollment，不补造旧账号资格；关闭时的空snapshot以后不变 |
| 固定Enrollment永久拒绝 / U | Core返回already_claimed等永久拒绝，90天后下游即使恢复可受理仍重试原参与 | 保留原rejection并complete，不再次调用Core、不生成新回执；临时不可用/抛错保持另一条恢复路径 |
| Claim/兑换响应丢失 / U | 相同code/requestKey重放，后续活动或码已停用 | 原Claim/Reward/预算，不创建替代奖励 |
| Billing响应丢失 / 内部worker | 已提交源资产，Reward尚pending，retry/recover | 原source/fulfillment/grant，资产和expiry不重复、不延长 |
| cancellation/hold中断 / 内部worker | durable intent后外部/DB后续失败，再恢复 | 原源关闭/hold约束继续生效，dispatch不抢跑 |
| provider创建超时 / staff | unknown→sync/recover同operation | 原provider幂等键；扫描不足不证明不存在；超重试期限只核对，不换键创建 |
| 已封禁受益人之后正常解封 | 恢复原发生期 | 活体个人归属与原窗口重检；解封不赠新寿命 |

**实际证据：** [onboarding service](../../../packages/saas-server/src/modules/promotion/onboarding/service.test.ts)中固定Enrollment的already_claimed永久拒绝及complete见[Core+Engagement最终记录](./promotion.md)，owner末次35/35替代早先34、不相加。主控generated Client遗漏唤醒恢复、Rewards v2 D1 10/10、[source D1](../../../tests/integration/promotion-billing-source.test.ts)15及资源D1 3/checkout4均已通过各自路径；[resource unit](../../../packages/saas-server/src/modules/promotion/discounts/resources/service.test.ts)的可控端口不等于真实provider。**版本/缺口：** D1-4完整84文件全部通过，包含Rewards v2与修复后的combined/payment recovery；此前D1-3 sticky-false和scan断言失败保留为历史。七期D1/SDK另有末期丢回复/晚到重放且不增身份证据；E2E-6有客户兑换原key恢复；P0两条真实首单有禁用后原key恢复原Session。P1r9实际退款/返利、P2r4续费、P3两类r3原invoice恢复已按各自provider/native/cleanup回执接受；完整跨域并发交错、wall-clock scheduler、其他provider未知组合与最终迁移root适用性仍待验。P3 Stripe适配D1 14/14另证明受控failed/action→同invoice paid和晚到/duplicate单调恢复，不代表真实失败付款、Analytics或完整返利N2。具体范围见[验证总览](./README.md)。

**结构修复的接受边界：** R1完成权与C2原purchase/admission Session关联恢复已合入，main真实D1 `integration-r1-c2-main-1`为16/16；C1进度/消费方的`integration-c1-main-1`为3files12/12。R2金融决定接受与永久来源停发已合入，`integration-r2-main-1`为6files55/55。各自证据不相加，外部provider仍受控。该历史检查点lint30/typecheck29通过，unit27-bounded的env-example原5秒超时（5096pass/24条件跳过/1fail）仍保留。D4/C3随后已有各自D1/SDK/后台浏览器及C3真实未付款Session恢复接受；最终迁移root的54文件D1与当前unit/E2E边界见[总览当前表](./README.md)，不沿用历史完整green。运营恢复仍不换原key重建、不释放占用，未实现接受不等于设计已经闭环。

C3的故障位置决定预期；以下复用本PB的恢复场景，不把不同故障当同一个“超时”：

| 故障/观察位置 | 必须保留的结果与拒绝行为 | 验证责任与当前边界 |
| --- | --- | --- |
| Stripe实际创建后结果丢失，native尚未关联 | 原purchase/admission均未关联，原customer/准入/key与一个真实Session保留；后台fresh证明后同批补双链/command/audit | C3 r3已独立接受真实未付款Session创建后丢回复→staff核对/恢复→成功回复再丢失→原命令重放；purchase/admission各1、command/audit各1、无金融行，不证明付款/返利或最终root适用性 |
| native关联或staff恢复已提交，浏览器结果丢失 | 原成功receipt可用原body/key找回；无新Session、无新准入、无第二logical audit | 历史e2e-d4-c3-main-1后台恢复范围已通过，C3 r3另有真实未付款Session同命令重放接受；不能把route.abort称作上行provider故障 |
| 完整人口无匹配/缺页/歧义/无原anchor | 分别保留no_match/incomplete/ambiguous/no-anchor；不写关联，无anchor时不访问provider | native纯状态/读取测试与真实D1、UI分别接受；完整零结果不证明全账号不存在 |
| 原staff命令成功后provider不可用 | 每次先live role/exact-target授权；同actor/key同参成功receipt无需provider可重放，变参拒绝 | 不把离线原成功重放变成绕过授权；SOURCE与实际D1/UI结果分开 |

[Sandbox setup](../../../.controller/promotion/verification/payments/checkout-recovery-sandbox.md)仅在独立测试Worker入口建立故障，生产无调试路由。普通browser seed只能证明相应界面状态；真实全链必须使用实际Stripe创建后丢结果的原购买。直接注入runtime.provider会抑制原customer准备，测试组合边界须保持正常准入规则，不能复制选择器或事后清空成功links。

## PB-COLLECTION-01

**角色/配置：** 已有个人资产的U；新参与配置与收款开关分别表达。用PB-WELCOME-01/REDEEM-01已受理的实际source，关闭Billing收款，Stripe凭据可不可用都不能影响本地历史。

| 步骤 | 预期结果 | 关联断言 |
| --- | --- | --- |
| 已受理奖励→关闭收款 | 仍能读历史/原奖励、恢复已承诺发放 | 本地读不热初始化provider；原source及目标保持 |
| U查看资产/促销/历史 | enabled=false仅描述收款能力 | grants、balances、Reward及原asset expiry仍存在，不错误显示全空 |
| 已有权益授权和用量消费 | 按真实权益/meter规则判定 | 功能/quota/credit存在才可用，Ledger守恒；不绕过业务授权 |
| 新现金checkout / 新参与开关关闭 | 各自阻止新的对应流程 | 没有新purchase或不应生成的Claim，但旧资产不被删除 |

**实际证据：** 主控[API D1](../../../tests/integration/promotion-api.test.ts)2例、[source/history D1](../../../tests/integration/promotion-billing-source.test.ts)15例与[generated Client场景](../../../tests/integration/promotion-scenarios.test.ts)两例已通过；Client固定收款关闭仍查原资产、原生Ledger消费/到期。另见[Billing矩阵](./billing.md)已执行的state49、platform-auth6、ledger18、修复后workbench5/fulfillment14/legacy22。**边界：** 纯Ledger消费不证明真实业务meter；本节UI未执行，exact业务授权/消费配置须用对应usage证据。

## 运行入口、状态审查与证据更新

沿现有Vitest+Cloudflare D1和Vitest+Playwright/app-frame，不建第二套runner。下列为现有定向入口，由协调主控在唯一窗口执行；文档owner没有执行它们。主控实际完整/定向结果与日志见上方快照，不将此命令清单误标为全部未跑：

```sh
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-api.test.ts
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-core.test.ts tests/integration/promotion-engagement.test.ts tests/integration/promotion-rewards.test.ts
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-scenarios.test.ts
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-check-ins.test.ts
pnpm exec vitest run --config vitest.e2e.config.ts tests/e2e/promotion-referrals.test.ts
```

generated Client入口为[public SDK](../../../apps/starter/clients/sdk/src/index.ts)与[admin SDK](../../../apps/starter/clients/admin-sdk/src/index.ts)，声明来自[生成public操作](../../../apps/starter/clients/sdk/src/generated/sdk.gen.ts)/[admin操作](../../../apps/starter/clients/admin-sdk/src/generated/sdk.gen.ts)。[promotion-scenarios.test.ts](../../../tests/integration/promotion-scenarios.test.ts)精确标题为 `PB-COMBINED-02: check-in and redemption share a campaign, grant once, consume and expire with matching ledger` 与 `PB-WELCOME-01/PB-WELCOME-02: admin configures finite gifts; verification without referral fixes the original schedule`；主控 `integration-main-focused.log` 中两例通过。`promotion-api.test.ts`同轮2例通过但使用手写fetch，不称generated SDK。

浏览器[promotion-workflows.test.ts](../../../apps/starter/tests/e2e/promotion-workflows.test.ts)有8个展开case：显式true主路径7个、显式false运行4个，其中3个共用，不能相加称11个独立场景。enabled E2E-6为7通过/1 mode skip：完整REDEEM后台配置/兑换/原key丢回复恢复/原资产ledger、calendar与rolling当期CHECKIN、WELCOME无邀请验证/七份承诺/首grant/重登录、ACCESS、context拒绝及synthetic ORDER通过。完整默认false baseline-3为199通过/11条件跳过/0失败，原baseline-2/R13失败保留；条件skip不算启用玩法通过。原失败与后续运行状态统一见[验证总览](./README.md)，不以未结束运行替代已结束结果。父控完整接受顺序与命令见[浏览器执行说明](./browser.md)；两种模式不能共用仍运行的preview，新人活动不能与其他signup用例并行。没有显式模式时准入相关case跳过，skip不等于主路径通过。

下列报告由各域维护；owner与main的执行层/时间分别标记。main实际结果可晚于owner报告的“未运行”，不会据此改写其原始记录；每个待验版本/路径仍保留：

| 责任 | 当前可追溯入口 | 主控实际证据与剩余边界 |
| --- | --- | --- |
| 资格/活动/Claim/Code | [Promotion矩阵](./promotion.md) / [Task](../../../.controller/promotion/verification/promotion.md) | owner分次Claims77/Codes28/campaign38；主控完整D1-2 Core19通过。owner未跑与main已跑分开；E2E-6完整兑换后台/客户流程通过，其他UI和全部竞争组合不由此覆盖 |
| 注册/邀请/新人/打卡 | [Engagement Task](../../../.controller/promotion/verification/engagement.md) / [领域说明](../engagement/README.md) | owner末次onboarding35不与旧结果相加；main referrals7/Engagement3及Shanghai1通过；E2E-6 WELCOME首次无邀请验证/七个承诺/首grant/重登录与calendar/rolling当期刷新通过。真实native Auth/Enrollment→七期SDK文件2/2及七期×20 Rewards11/11已通过；后六期UI、下一周期签到资产UI、完整手册配方同一链仍待 |
| 计划/发放/hold/撤回 | [权益矩阵](./entitlements.md) / [Task](../../../.controller/promotion/verification/entitlements.md) | main source15/reversal8及Rewards旧三期证据保留；新七期×20 D1文件11/11与Auth/SDK七期文件2/2分别通过，不相加；UI/生产调度/周月分支仍待 |
| Stripe/付款/返积分/订单 | [Payments](./payments.md) / [Task](../../../.controller/promotion/verification/payments.md) / [联合报告](./payment-combined.md) | 本地D1外部Stripe受控；历史P0与E2E context拒绝各保留原版本。P1r9返利/退款、P2r4月付续费、P3两类r3第三invoice恢复及N=2拒绝、P4r1父券/子码限次和墙钟到期均独立接受。P1r4 review/Claim0及P3r1/r2保留RED；完整SCA、任意商品组合和最终迁移root provider适用性仍待，见[总览](./README.md) |
| 消费/配额/余额 | [Billing矩阵](./billing.md) / [Task](../../../.controller/promotion/verification/billing.md) | main state49（含flat/block/additive/multi-rate/calendar）通过；旧fulfillment14/workbench5/legacy22修复后41/41；owner pure71/calendar52不累计为新增D1 |
| 正常授权矩阵 | [权限矩阵](./permissions.md) / [Task](../../../.controller/promotion/verification/permissions.md) | owner操作声明32；main Permissions18和API2通过；E2E-6的PB-ACCESS-01单例通过，完整角色矩阵/其余浏览器动作及传输层仍未验收 |
| 后台到独立客户 | [浏览器报告](./browser.md) / [Task](../../../.controller/promotion/verification/browser.md) | enabled E2E-6: 7 pass/1 mode skip，含完整兑换原key/资产链；完整默认false baseline-3: 199 pass/11 conditional skip/0 fail；P0两条真实首单也已通过，其他路径仍按各自边界。后续执行以[总览](./README.md)为准 |
| Client/跨域/统一执行 | [验证总览](./README.md) / [Integration Task](../../../.controller/promotion/verification/integration.md) | 最终五域133文件unit 2152pass/1skip、核心54文件D1 577pass/1条件skip；Vinext及canonical Client check/build/test各exit0、Client test13/13。原unit RED、定向186/native29/startup49/rule189分别记录、不相加；root types新setup UI 5诊断与lint142仍RED。最终关闭E2E仍RED（21文件10pass/11fail、50pass/20fail/10skip）；开启单文件enabled-2为6pass/1fail/1skip、562.494s。8path SOURCE已接、3file69/69独立通过，最新窄lint exit75/零执行；迁移后runtime语义已核对，最终browser/provider/audit仍待，SOURCE不升级为浏览器接受；精确回执见总览/主控接受 |

新增运行证据必须带PB编号、真实test路径/标题、执行命令与结果、fixture/provider边界及未覆盖分支。失败保留实际预期和原证据；未运行保持未运行，不能只因为另一个案例通过就整体改成已验证。
