---
schema: document
status: active
description: Promotion奖励承诺、可信来源与原资产撤回的状态迁移和验证证据。
---

# 权益发放与恢复验证

> [文档地图](../../README.md) · [领域入口](README.md)

本域负责Promotion决定成为真实Billing资产的边界。消费、reservation/settlement、一般expiry/aggregate quota策略由[Billing验证](./billing.md)拥有；本域只检查原奖励来源撤回不借用其他批次、held/consumed缺口如实进入review。实际类型与状态：[Rewards contract](../../../packages/saas-server/src/modules/promotion/rewards/contracts.ts)、[worker](../../../packages/saas-server/src/modules/promotion/rewards/service.ts)、[Billing fulfillment](../../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts)、[累计撤回](../../../packages/saas-server/src/modules/billing/fulfillment/reversal-contracts.ts)。

## 原生状态与不可变事实

| 对象 | 状态 | 保持不变 |
| --- | --- | --- |
| 有限承诺 | claim及全部occurrence已持久，尚未逐次到账 | 包revision、quantity、target、原anchor、每次startsAt/expiresAt、全部预算 |
| Reward | pending、processing、blocked、succeeded、canceled | rewardId/source identity与固定recipe，不能重试时改用latest或当前时间 |
| Billing source | 未创建、open、held、revoked，由永久owner/grant/hold/revoke回执决定 | rewardId全局owner、target、recipe快照；held/revoked不由普通retry解除 |
| Fulfillment | scheduled、pending、processing、retry_wait、blocked、succeeded、canceled | effect key、固定window、原source、grant关联；attempt可增加 |
| 资产显示 | pending、credited、partially_reversed、reversed、expired、blocked、canceled | 来自实际原Grant/Bucket，显示不是可花余额 |
| 累计撤回 | 已提交quantity高水位及每effect desired/reversed/unrecovered | 不能乱序减低高水位、借另一source补扣、恢复历史到期 |

## Reward迁移表

| 编号 | 前态与事件 | 守卫 | 合法结果 / 不变量 |
| --- | --- | --- | --- |
| RE-01 | pending/blocked → fulfill/retry | 已到期、live个人owner已验证未封禁、无永久hold | processing后由真实Billing结果决定；参数为原Reward |
| RE-02 | future pending → fulfill/recover | startsAt尚未到 | 保持pending，零Billing调用 |
| RE-03 | processing → 重复fulfill | lease尚未到nextAttemptAt | 保持processing，零并行新attempt |
| RE-04 | processing → 超时recover | lease已到、source仍开放 | 恢复原来源，不猜前次是否成功；同grant回执 |
| RE-05 | 任意非终态 → recipient暂不可用 | user/verification/个人owner不匹配或封禁 | pending+固定重试；不是永久grant拒绝，不改原expiry |
| RE-06 | processing → Billing成功/延迟/拒绝/异常 | 原source状态及依赖结果 | 全effect成功才succeeded；未来effect保持pending；可恢复异常pending；规则缺失blocked |
| RE-07 | succeeded/canceled → fulfill/retry | 终态 | 不发新grant，不新占预算 |
| RE-08 | 任意存在Reward → cancel | 持久取消先行 | canceled+cancellation_pending后完成原来源closure/revoke；丢响应可恢复 |
| RE-09 | pending/processing/blocked/succeeded → hold | 待核对退款等可信指令 | blocked+source_hold_pending后source_held；已发资产不删除；普通retry不可解除 |
| RE-10 | blocked/source_hold_pending → recover | 任意startsAt（含未来） | 仅建立Billing hold，禁止grant抢跑 |
| RE-11 | blocked/source_held → recover/retry | hold已持久 | 不自动发放或解除 |
| RE-12 | succeeded → 累计部分撤回 | 纯credit、原source完整 | 原bucket增量扣；held/consumed不足留review；不可借其他来源 |
| RE-13 | 未完整发放 → 部分撤回 | 无原source/缺effect/非credit | hold+review，禁止之后gross发放 |
| RE-14 | 任意 → 全撤回，再迟到旧部分 | 累计量等于原quantity或已canceled | full closure保持，旧通知不再走部分扣减 |
| RE-15 | recover一批多Reward | limit有限，按due/retry排序 | 独立失败不阻塞其他条；每调用最多50，不无限catch-up |

## 迁移证据与缺口处置

| 范围 | 已有证据 | 缺口与当前处置 |
| --- | --- | --- |
| 固定日/周/月/年计划、截止与expiry分离 | [planning.test.ts](../../../packages/saas-server/src/modules/promotion/rewards/planning.test.ts) 原14例已执行；本次新增PB-WELCOME-02一例单独通过；原reference.test.ts 2例 | exact7×20固定七个日窗口、总quantity/budget140、原key重放；既有120次exact limit、delay后cutoff±1ms、月末/闰日证据保留。本次只跑新增一例，未重跑其余14例或reference |
| 资产投影 | [projection.test.ts](../../../packages/saas-server/src/modules/promotion/rewards/projection.test.ts) 17例已执行 | 新补成功effect分别混合七种状态、实际资产与五种Reward状态独立、起点等于now、多个有界/无界窗口；投影不是可消费余额或消费策略证明 |
| Reward RE-01..07 | [service.test.ts](../../../packages/saas-server/src/modules/promotion/rewards/service.test.ts) 第一组 | native recipient与CAS SQL；三种可重入状态、两种终态、future/lease拒绝、四种recipient拒绝、Billing异常/空/部分/规则拒绝。Billing端口可控，未证明真实D1原子竞争 |
| Reward RE-08..14 | service.test.ts第二组；[promotion-rewards.test.ts](../../../tests/integration/promotion-rewards.test.ts) 已增强，D1未执行 | 新补丢grant/hold/revoke响应、取消/hold先于late success、full后stale partial、不完整/混合source进入hold+review、非法数量/缺失ID无副作用；真实Billing幂等与资金结果由source测试另证 |
| Reward RE-15 | service.test.ts recovery案例；promotion-rewards.test.ts delayed catch-up | 已执行小limit分页、单项失败隔离及超大limit只处理50条、剩余1条下次恢复；D1有限catch-up源码保留原anchor/expiry，且核对三次独立source/bucket身份。没有把同连接并发调度等同Cloudflare多session |
| source/fulfillment/reversal | [source子Task](../../../.controller/promotion/verification/entitlements/sources.md) 审查完成；source-state23+reversal20已执行 | 七状态×hold/revoke与due/retry边界补证完成；不完整effect整组零扣、不同wallet多effect缺口不可转扣其他来源已补；真实D1仍待统一窗口 |
| 初次已部分退款 | core claimFromFact22 SQLite unit，原子blocked/source_hold_pending；本域service.test.ts RE-09/10 | 本域已执行该初态future recover/retry零grant；新D1案例从持久blocked row开始，验证真实Billing hold回执与到期后不发放。该fixture不冒充调用claimFromFact，授权准入由core证明 |
| Client/UI关联 | parent生成Client整合、levefa浏览器拥有；#49768明确授权本域扩展既有WELCOME SDK场景 | 从真实注册/首次验证/Enrollment/Core的七份原Reward继续履约，保留首期admin dispatch/customer SDK，后六期native时钟边界及最终SDK持久进度7；扩展后的场景未运行，browser/wall-clock调度仍由其接受 |

## Billing原生source迁移证据

`source-state.test.ts`执行实际Billing source service与ledger SQL，只有SQLite适配边界。scheduled由真实grant规划生成，succeeded/canceled经真实服务形成；其余状态seed持久中断点，再由原生恢复/资金路径继续。

| Fulfillment前态 | 到期自动恢复 | hold/replay | revoke/replay |
| --- | --- | --- | --- |
| scheduled | due前1ms零attempt；等于due→succeeded | blocked/source_held，显式retry与自动恢复都不发放 | canceled，零grant，source永久closed |
| pending / processing | 原source/effect/window→succeeded | 同上 | 同上 |
| retry_wait | nextAttemptAt前1ms跳过，等于边界恢复 | 同上 | 同上 |
| blocked | 自动跳过且不增attempt；显式原source可恢复缺失规则 | source_held不因普通retry解除 | canceled，零grant |
| succeeded | 不新增attempt或grant | 同grant资产保留；后续revoke只撤原6单位 | 同grant/bucket一次撤6，replay不新增source/grant/ledger/event |
| canceled | 永久终态 | canceled不变；source_canceled优先 | canceled不变，持续拒绝发放 |

累计撤回的原有效case保留：1→3→duplicate/stale不降低高水位，MAX安全整数、不线性recipe拒绝、release后原累计不二次扣、原expiry不续期。新增8个参数证明：推进后无grant/后续bucket缺失/后续非credit时整组零扣且高水位不动；held/consumed/expired缺口按grantId匹配，即使另一effect或同target另一source有余额也不补扣，另一wallet/revision/unit只撤自己的目标量。

两个D1文件已加强真实source/fulfillment/grant/bucket/event/ledger及永久owner/grant回执关联；撤回从bucket出发LEFT JOIN，要求真实bucket集合精确一致且ledger非空，避免空JOIN虚过。新部分发放→review→hold→cancel轨迹只撤已发的原effect28单位，另一source两bucket保持原样。原换target/recipe、封禁/恢复、资金batch中hold/closure与并发race证据保留，均未运行D1。

## 已执行与待执行

本轮本主控的focused unit：

```text
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/rewards/service.test.ts
1 file / 45 passed，5.56s，exit 0（最终增加原quantity/identity拒绝与50条exact cap后）

pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/rewards/planning.test.ts packages/saas-server/src/modules/promotion/rewards/projection.test.ts
2 files / 31 passed，605ms，exit 0

pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/billing/fulfillment/source-state.test.ts
1 file / 23 passed，3.12s，exit 0（headless menevo执行，主控已审查）

pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/billing/ledger/reversal.test.ts
1 file / 20 passed，519ms，exit 0（headless menevo最终执行，主控已审查）
```

worker的45例执行真实Reward/recipient SQL与CAS，Billing grant/hold/revoke/reverse为显式可控端口。`tests/fixtures/sqlite-d1.ts`只在Node SQLite生成native schema列/索引并提供D1形状的batch；没有重建完整migration/FK行为、Cloudflare会话语义或多连接竞争，因此不能称D1验收。纯planning/projection不涉及持久层。本轮没有根据测试通过更改生产规则。

首轮5个受影响unit文件合计119例通过；该数量不是状态完备性声明，实际映射见上表与子Task。后续到期补证与lint窄修见末节。[promotion-rewards.test.ts](../../../tests/integration/promotion-rewards.test.ts) 当前11例、[promotion-billing-source.test.ts](../../../tests/integration/promotion-billing-source.test.ts) 15例及[promotion-reversal.test.ts](../../../tests/integration/promotion-reversal.test.ts) 8例，共34例源码就绪；此前总控接受source15/reversal8及Rewards v1的10例，具体版本见末节，新增第11例未运行。本主控未执行D1。由zulupe/hazu在统一窗口运行这三个本域文件：

```text
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-rewards.test.ts tests/integration/promotion-billing-source.test.ts tests/integration/promotion-reversal.test.ts
```

普通全仓checks、真实D1、生成Client与浏览器路径的执行状态由总控接受记录负责。本域未运行这些检查，也未迁移、安装依赖或写真实provider；运行失败时保留原断言后定位真实产品/fixture原因。

## 文档场景映射

| 场景 | 本域证据与局限 | 接收方 |
| --- | --- | --- |
| PB-WELCOME-01 | 固定Reward recipe与真实promotion/system来源；实际grant/source/bucket/ledger链；本fixture只发credit，不冒充信用+feature联合玩法验收 | zulupe跨域与levefa UI |
| PB-WELCOME-02 | exact7×20持久Reward轨迹已由main在Rewards文件11/11中接受；另扩既有生成SDK WELCOME为真实注册/验证→七份Core承诺→七份Catalog原资产与SDK进度7，新增边界仍未运行。weekly/monthly由planning证明 | vemibo交限定场景delta，zulupe统一接受 |
| PB-REFUND-01 | initial hold、partial→full→stale、原source高水位、未完整/非credit review、held/consumed/expired缺口；真实并发留D1 | zulupe与povema消费域 |
| PB-RECOVERY-01 | 丢响应原key恢复、live recipient暂停/恢复、未来hold先恢复、lease边界；D1原grant/fulfillment身份断言已加强 | zulupe |
| PB-REDEEM-01 / PB-COMBINED-02 | 交付下面的claim→资金关联断言；发码/兑换资格与联合API流程不在本域重实现 | zipune、zulupe、levefa |

## 跨域关联断言

文档玩法的PB-*编号由[案例目录](./scenarios.md)拥有。本域提供同一条链，不能以HTTP 200或UI toast代替：

1. 从操作返回claimId查promotion_claim；用同claimId查每条Reward，固定targetUserId/workspaceId、packageId/revision、quantity、occurrence与原times。
2. 用Reward.fulfillmentIds与billing_fulfillment.sourceKind=promotion/sourceId=rewardId互核；effectSnapshot含同target/package/quantity/window，禁止purchase/admin冒充。
3. 用fulfillment.grantId查billing_grant；每个sourceKey/effectId/package引用回指同原effect；grant.sourceKind=promotion/sourceId=rewardId。
4. 用grantId查billing_bucket，再用bucketId查billing_ledger；积分原量=available+held+consumed+expired+reversed，时刻不随恢复重锚。
5. 用billing_source/sourceRecordId、billing_commerce_request原source owner/grant/hold/revoke回执及billing_event同sourceId核对真实system actor；用户safe projection不泄露内部来源或他人身份。
6. 初次partial hold、full取消及晚到恢复后核对同源批次数不增加，其他source的available/held/consumed不受撤回影响；退款receipt.rewardId指向同Reward。

`promotion-rewards.test.ts`在重复dispatch、丢响应恢复、有限catch-up和full后stale轨迹复用`assertIssuedReward`，逐项核对以上链、原Catalog expiry、五分量ledger之和与funding event的system actor；hold轨迹额外核对永久source hold回执。源码存在、SQLite执行、真实D1执行、生成Client路径与浏览器路径分别记录；当前只报告前两层实际结果。

## 验收lint窄修与到期补证

2026-11-01总控请求#34952/#35318：接受候选lint报告指出`planGrantSource`复杂度31，以及`effectDefinition`未使用的模块导出。本域只在root改两行：bucket直接采用同一循环已计算的grant.periodStart/periodEnd，保持period一源；`effectDefinition`保留函数和唯一调用但移除export。候选未写，未运行全仓lint/typecheck；是否清除对应lint错误由总控窗口确认。

| 关切 / 状态×事件 | 真实断言及已有证据 | 本次处置 / 执行层 |
| --- | --- | --- |
| scheduled → 迟到首发，now为原expiry-1/expiry/expiry+1 | 新`source-state.test.ts`参数化3格：相同effect/window/grant，余额6/0/0；再过60s同source replay不加source/grant/bucket/ledger/event | 新补，native Billing SQL/SQLite通过；不把raw bucket尚未重分类视为可用余额 |
| ledger已发但fulfillment link丢失 → 到期后recover | 新case将原row置processing、link置null；恢复原grantId，原到期、零可用，source/grant/bucket/ledger快照不变 | 新补，native Billing SQL/SQLite通过；新增attempt/event仅记录恢复，不是再发放 |
| 未发/已发source → hold → 跨expiry → due scan/显式retry/source replay | 新2格，各在expiry±1与exact boundary观察：未发保持blocked且零grant；已发保留原grant但到期余额归零；永久hold回执不消失 | 新补，native Billing SQL/SQLite通过 |
| 三次有限日批次，第一批已发且held → 第一批到期 / 第三批到期发放 | 新D1`PB-WELCOME-02: holding one finite batch...`：expiry-1/expiry/expiry+1第一批显示credited/expired/expired；总可用均6，因为后续独立批次，不能据总余额误判旧积分有效；三批恰好三个原grant/bucket，retry无第四批 | 新增真实服务/D1源码，未运行；没有mock Billing或新增runner |
| reservation hold跨expiry的结算/释放 | 既有`billing-ledger.test.ts` earliest-expiry/unknown-execution，以及Billing owner的`billing-state-scenarios.test.ts` PB-BIL-03/04 | 只映射，不重复本域测试；执行由Billing与总控记录 |
| 同一邀请注册/同key重启、兄弟领取失败后恢复 | 既有onboarding service lost-completion与PB-RECOVERY-01 sibling case：原firstKey/secondKey重放，仅两份receipt；native enrollment store replay固定source/target/revision/anchor；Claims actor/request变参拒绝、admissionKey防换key重复 | 已有有效覆盖，不复制engagement规则或Claim sink；本轮只读review、未重跑该域。不同新invitee有独立actor与registration source，仍按活动额度产生独立承诺 |

本次唯一focused运行：

```text
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/billing/fulfillment/source-state.test.ts packages/saas-server/src/modules/billing/fulfillment/source-selector.test.ts
2 files / 44 passed（29 source-state + 15 source-selector），14.61s，exit 0
```

新增source-state6例正好补上述时间/恢复/hold缺口；合法/拒绝/终态、同异key与并发的其余映射沿上文原模型，未从实现分支复制预期，未以数量声称完备。D1差异与条件batch/多session仍待总控；未运行新D1、全局检查、迁移或provider写。

## 首次D1接受失败与v1修正

总控#37599提供`/tmp/xsaas-promotion-final-validation-20261101/integration-2.log:1735..1903`。本次由总控执行的真实D1中，source文件15例和reversal文件8例通过；Reward文件10例有6例失败。原始失败保留，不将本节的SQLite修正结果称为D1复验通过。

| 原失败 | 原actual / 错误预期与原因 | root修正，保留的业务断言 |
| --- | --- | --- |
| duplicate dispatch、lost response、finite delayed catch-up、PB-WELCOME-02 held batch、full→stale（五例） | 都在`assertIssuedReward`同一行失败。actual correlationId=原fulfillmentId，预期却是Reward ID；actual sourceId已正确等于Reward。native `applyFulfillment`把ledger command correlationId固定为record.id，而sourceId固定为record.sourceId | correlationId精确核对fulfillment.id，同时继续精确核对reward sourceId/sourceKey、grantId、package/revision、system actor以及完整bucket/ledger资金守恒。不改生产事件、金额或次数；source-state native SQL单位证据同步加该correlation断言 |
| future source_hold_pending | 原actual global recover.examined=2，预期0。recover无workspace/claim过滤，本文件较早history fixture留有三个pending，较早失败的三期fixture留有未来两期；中间day+1 sweep后还有两条day+2工作。该计数失败发生在目标held source零grant断言之前，不是已观测到held source发放 | 每个case结束后通过native Reward.cancel顺序关闭本case创建的reward IDs；不删记录、不清空全局表、不改recover过滤/limit，不吞cleanup错误。原examined=0及目标零grant/fulfillment断言原样保留，fixture不再向后续case泄漏scheduler工作 |

新增worker小unit：同一native SQL库里一条future source_hold_pending与另一条due Reward，global recover合法examined2/blocked1/succeeded1；hold只指原held ID、grant只指due ID；越过future due后仍零额外grant和零recover候选。它证明global计数不能代表某个held source获资；Billing端口依旧可控，不能充当D1隔离接受。

```text
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/rewards/service.test.ts packages/saas-server/src/modules/billing/fulfillment/source-state.test.ts
2 files / 75 passed（46 worker + 29 native Billing SQL），3.09s，exit 0，start 15:32:38
```

只改三个测试文件与本模型/Task；无生产代码变更。当前候选相对patch为`/tmp/promo-rewards-vemibo-d1-assertions.patch`，说明为同名前缀`.md`。D1修正尚未复验，由总控统一执行；本主控未运行D1/heavy、未改候选或迁移/provider/依赖。

### v2按held来源核对

总控后续#38032明确要求future hold只按自己来源判断，#38164确认v1已吸入当前candidate，父窗口focused unit89/89通过（含本域75），真实D1记录`integration-rewards-fixed.log`仍在执行。保留v1 patch/说明及其实际结果，不覆写为v2或推断D1已通过。

v2仅调整future hold一个case：两次global recover正常执行，不再把其全局examined=1/0当作该source的业务预期；第一轮后精确读取原Reward，要求blocked/source_held、attemptCount0、空fulfillmentIds；越过未来due、retry和再recover后原完整row不变。继续保留workspace ledger零grant，同时新增sourceKind=promotion/sourceId=原rewardId/workspaceId=原target的精确零grant与零fulfillment查询。金额、窗口、hold永久receipt、event/ledger关联均不变，v1 fixture closure继续防跨case scheduler污染。

该单文件delta为`/tmp/promo-rewards-vemibo-d1-hold-scope-v2.patch`，相对已包含v1的当前candidate；说明为同名前缀`.md`。没有新unit/运行器/生产修正；unit内容与父窗口已验证v1一致，不无理由重跑。v2 D1未运行，待总控当前v1结论后统一接受。

总控#38264随后确认：v1的真实D1 Rewards文件 **10/10 passed，31.66s**，日志`/tmp/xsaas-promotion-final-validation-20261101/integration-rewards-fixed.log`；初始六失败全部消除，source余额断言未弱化。此结论仅针对已吸入v1，不表示v2已执行；v2 scope delta由总控review并纳入下一轮full D1，结果单独记录。父窗口focused **89 passed** 由本域75、currency5和CMS9组成，不与全量4634累计，也不把本域重跑当新增覆盖。

## #48766 exact7×20有限资产链

`promotion-rewards.test.ts`新增第11例`PB-WELCOME-02: exact seven daily grants of twenty keep their original windows through late recovery`，从真实持久Claim/Reward开始调用native worker与Billing，不替代Auth、Enrollment或Core预算准入的证明。原三期case保留其独立held/expiry边界；本例新增完整七期140单位承诺和最后一期返回丢失后跨全部到期恢复的轨迹。

| 时刻 / 事件 | 独立预期及资产断言 |
| --- | --- |
| 原anchor规划 | occurrence严格0..6，原startsAt逐日固定，quantity/budget每期20、Claim预算140；没有第八个Reward |
| 每一期due-1 / due | due前原Reward pending、attempt0、空fulfillmentIds，原source零fulfillment，已有grant数严格为此前期数；due时只多出该期20，原source/fulfillment/grant/bucket/expiry完整互指。due前可用量依次0/20/40/40/40/40/40，due时20/40/40/40/40/40/40 |
| 最后一期Billing实际提交后丢响应 | 前六期终态重试保持原身份；第七期实际有原资产而Reward pending/storage_unavailable，attempt1、空link。七个sourceRecordId/grantId/bucketId均独立；七个funding ledger availableDelta总和140 |
| anchor+9d及+30d恢复 / 原Reward重试 | 第七期沿原source/key/recipe找回原fulfillment，七期ID和原2d expiry全部不变；实际可用0，客户投影全部succeeded/expired。七桶与七ledger row快照原样，所有grant总量140，无第八份资产 |
| 每个桶的资金链 | 每次`assertIssuedReward`逐一要求available/held/consumed/expired/reversed等于同bucket全部ledger delta之和，五分量合计原grant amount；真实funding event必须是system:promotion且correlationId为原fulfillment.id。到期余额读取排除旧桶，不误把raw available尚未重分类当成可用余额 |

fixture只将默认quantity3参数化为可选20，并按全计划保留足够活动预算；其余旧case默认值和afterEach原生cancel收尾不变。唯一故障注入是native grant已经提交后的响应丢失，没有mock Billing资产或新增runner。

本轮只执行新增pure planning case：

```text
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/rewards/planning.test.ts -t PB-WELCOME-02
1 file / 1 passed，14 skipped，1.06s，exit 0，start 10:38:10
log: /tmp/promo-rewards-vemibo-seven-by-twenty-unit.log
```

该unit验证原anchor七个窗口、总quantity/budget140和同key计划重放，不能充当新增D1接受。新增D1仅source ready，原10/10结果保留为旧v1；本轮无D1/browser/global/provider/迁移、无候选或冻结runner入口写入，未改共享scenarios与acceptance记录。相对固定候选的精确patch与路径说明为`/tmp/promo-rewards-vemibo-seven-by-twenty.patch`及同名前缀`.md`。

## #49768 Auth/Enrollment到全部七期的场景补证

Main先在`integration-rewards-seven-periods-1.log`记录10通过/1失败：新七期fixture把154个bind合并到一条SQL，未进入dispatch。仅把fixture改为22-bind单行statement组成一次原子`db.batch`后，main的`integration-rewards-seven-periods-2.log`实际 **11/11 passed**，main报告外层27.18s，Vitest日志16.59s。原red保留；该green证明持久Reward→七份资产，不冒充注册或Core准入证明。修正与Core只读batch核对见[本Task](../../../.controller/promotion/verification/entitlements.md)。

本轮parent明确授权唯一共享源码`promotion-scenarios.test.ts`中的既有WELCOME场景，其他combined场景和helpers原样保留。配置仍是实际Catalog包、quantity1、每期1h window，只把有限次数3改为7；不是又seed一份Claim/Reward，也不把它叫七期×20的配方接受。

| 链路 / 边界 | 本次新增断言 |
| --- | --- |
| generated admin SDK发布激活→真实account/首次verification→Enrollment/Core | 保留原调用路径及重复onboarding；七个occurrence0..6固定原verifiedAt，各自日开始/1h截止、原Catalog revision、真实registration source与个人target；单Claim预算7，首次customer SDK进度planned7/pending7 |
| 第一期原admin API dispatch与customer SDK | 保留首发成功、仅一个真实fulfillment及原ledger断言；新增customer Billing读在billing disabled时仍看到原资产和Catalog amount×quantity |
| 后六期due-1 / due | 只对这些原Reward调用native worker，future retry不改row、不建grant/fulfillment、可用0；exact due原source成功。Billing沿worker的同一scoped now，使用真实registry，没有注入Billing mock |
| 全七期每个expiry-1 / expiry / expiry+1 | 原grant/bucket/fulfillment互指及原窗口不变；当前期可用量严格Catalog amount×quantity/0/0，客户native投影credited/expired/expired，真实system:promotion effect；七个grant/bucket/sourceRecordId均独立 |
| +8d / +30d重试原onboarding与七个Reward | 仍是原Claim的七个rewardIds与fulfillmentIds；全部expired、live可用0，原七份grant/bucket及完整ledger row快照不变，逐桶五分量=同桶ledger deltas；没有第八份 |
| 真实customer SDK最终回读 | 原campaign的planned7/succeeded7/pending0、无nextStartsAt；原anchor/终期截止固定，Rewards列表恰为原七个ID且均succeeded。SDK读取真实当前时间，只断言持久交付进度；未来expiry显示和余额由上述native scoped clock验证，不宣称浏览器时钟已经走过30d |

本轮只更新该既有场景、本Task与本矩阵；既有combined case和所有共享helpers保持逐字不变。不增加金融SQL写、不改全局Date.now、不mock registry或另建钱包；新增资产全部走原生服务。扩展场景source ready，未运行D1/browser/provider/global/candidate，定向接受归main。精确当前候选delta见`/tmp/promo-rewards-vemibo-welcome-seven-sdk.patch`及同名前缀`.md`。
