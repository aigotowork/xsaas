---
schema: delivery
description: 将现有产品逐步迁为可组合 SaaS、多应用双 Vite 工作区的结果与验收计划
status: completed
stages:
  composition-closure:
    description: 应用最小合同与独立交付链路的结构性收口
    tasks:
      - ../../../.controller/application-composition/xsaasr-1/tasks/application-contract-closure.md
      - ../../../.controller/application-composition/xsaasr-1/tasks/independent-application-release.md
  structural-outcomes:
    description: 真实执行模型、应用装配与第二产品业务和数据演进闭环
    tasks:
      - ../../../.controller/application-composition/xsaasr-1/tasks/structural-execution.md
      - ../../../.controller/application-composition/xsaasr-1/tasks/structural-application.md
  target-context:
    description: 应用目标、历史基线和生成输出明确且不会串目标
  reusable-slice:
    description: 两个应用消费同一份完整服务端能力和真实接口
    depends_on: [{stage: target-context, condition: 目标解析及历史基线可安全选取}]
  dual-spa:
    description: 产品和 Admin 的同一 React 源码同时支持独立 Vite 与生产挂载
    depends_on: [{stage: reusable-slice, condition: 请求作用域和所需 browser HTTP 操作可用}]
  complete-capabilities:
    description: 其余基座领域和全部现有用户管理路径归入目标拥有者
    depends_on: [{stage: reusable-slice, condition: server 模块和纯契约边界已由双应用验证}]
  integration:
    description: 根单应用退出且两个应用的构建发布和真实旅程完成统一验收
    tasks: [../../../.controller/application-composition/xsaasr-1/task.md]
    depends_on:
      - {stage: composition-closure, condition: 应用原生合同、真实应用选择与隔离证据和独立交付计划均已组合接收}
      - {stage: structural-outcomes, condition: 运行所有权、代表性第二应用及独立历史交付均有真实证据}
      - {stage: dual-spa, condition: 两种启动入口和关键浏览器流程一致}
      - {stage: complete-capabilities, condition: 当前功能归属与迁移映射已全部接通}
---

# 迁移阶段、验收与回退

> [方案入口](README.md) · [目录映射](migration-map.md) · [服务端设计](server-and-data.md) · [客户端与 Admin](client-and-admin.md)

本页保留结果与验收设计。XSAASR-1 已授权并完成批量目录迁移，领域适配与验证见[执行记录](../../../.controller/application-composition/xsaasr-1/task.md)。目录迁移不授权执行迁库、部署或资源替换。按可运行结果分阶段，不以“目录已经创建”作为完成标准。

## 上层目标、结果覆盖与接收责任

本 Delivery 实现 [Roadmap](../../../.controller/service-architecture/roadmap.md) 的 `application-composition` 能力项所选[架构 Proposal](architecture.md)：原产品保留完整能力，第二应用用真实业务证明可复用、可隔离、可独立演进。Proposal 接受不代表已实现。本轮不包含实际部署、发布或远端迁库，也不要求第二应用开启所有可选模块；这些排除不能移除下面的原定结果。

### 已确认的验收拆分（2026-11-12）

本次产品迁移已在声明的本地范围完成组合接收。主控核对了真实运行、原生工程检查、独立历史和固定候选回执；本轮验收关系与恢复入口检查通过，见[中央接收盘点](../../../.controller/application-composition/xsaasr-1/central-verification.md#approved-toolproduct-acceptance-split-and-product-evidence-reconciliation-2026-11-12)。原条件跳过、未启用能力、远端 CI/部署及独立工具未接收范围均保留。

用户已明确采纳“工具另行接收”：本次多应用产品迁移按真实业务、授权、隔离、数据历史、原生契约、双入口和同产物交付证据验收，取消“本次迁移必须让自建 Fallow 取得全程序 Complete”的完成承诺。此决定仅适用于 XSAASR-1，不修改仓库通用审计政策，也不豁免其余产品和工程检查。

[Fallow 工具任务](../../../.controller/application-composition/xsaasr-1/tasks/selected-application-analysis.md)退出本 Delivery 的必需任务聚合和执行依赖，保留为独立未接收工作。最后正式审计仍是 exit 2、44 条 DynamicBehavior、2 条 NoProject、无 verdict；默认工具的协议失配及未持久化实验均未解决。所有 findings、失败与覆盖限制保留，不能因拆分写成 PASS。该任务及历史反例不授权恢复解释器、原型或生成代码证明研究。

| 原定结果与领域保证 | 当前负责的完整任务 | 接收所需结果与当前缺口 |
| --- | --- | --- |
| 显式应用选择；配置、资源、契约、生成与产物不串用 | [应用装配与第二产品](../../../.controller/application-composition/xsaasr-1/tasks/structural-application.md) | 双应用实际编译/生成、独立历史、四包构建与仓库外消费有通过证据；本轮应用消费合同已接收。Fallow 另行接收，应用隔离按真实选择和跨应用负控接收，不从局部构建推断全部隔离 |
| 应用拥有扩展注册；领域规则与公开窄契约唯一；全部默认消费者使用同一选择 | 同一应用任务 | 应用Billing选择已贯通customer/staff、Team seats/trial、promotion/recovery、scheduler、Stripe、pricing/discovery/Analytics及sandbox，中央显式传入商业/折扣能力后不再反向读取应用选择，全部六条装配循环已消除；当前native7文件51项、受影响原浏览器28个不同场景及双strict/完整lint通过。原条件skip保留，工具消费者/输入模型未接收项转入独立工具范围 |
| 当前 invocation 拥有请求资源；Product/Admin 身份、取消、提交与恢复语义一致 | [执行到界面完成](../../../.controller/application-composition/xsaasr-1/tasks/structural-execution.md) | 读取取消/权限边界及恢复有原生证据；同版本workerd优化Promise标签缺陷已复现，回移上游修正和应用lazy标签后真实loader before500/after200、完整Starter生产309通过/17原条件skip且无ownership错误，独立开发六流程通过。旧故障当次Promise标签未直接读取；未覆盖条件配置保持限制 |
| 一次真实故障可从浏览器关联到服务端操作、责任阶段和原异常；加载与业务执行可区分 | 同一执行任务，主控接收真实本地生产旅程 | [诊断合同](structural-solution.md#诊断能力的贯通接收2026-11-09)及原生正负控制已接收；[上游修正证据](../../../.controller/application-composition/xsaasr-1/central-verification.md#optimized-promise-ownership-upstream-cause-and-compatible-correction)建立实际优化Promise机制与真实loader before/after。旧故障当次具体Promise标签未直接读取，不把JS关联当native owner |
| 相同 React 入口在独立 Vite 与生产宿主完成真实任务 | 执行任务负责生命周期与观察；应用任务负责 Example 同一业务链 | Starter独立六流程及完整生产309/17原skip通过；Example本轮表单修正后完整生产5及独立开发通过。首次编译/导航与8秒业务阶段分开观察，保留全部权限/持久化断言，不宣称性能修复 |
| 第二应用自有实体/写入、真实租户授权、进程内窄服务调用、产品及 staff Admin | 同一应用任务 | 真实业务、租户/staff、持久化、自有历史、生产5项及独立开发流程已接收；保留权限与提交恢复断言，最终组合接收仍由主控完成 |
| 原产品能力、数据库历史、授权和任务事实保持；第二应用拥有独立增量与交付目标 | 应用任务提交装配/数据/交付结果；[主控接收任务](../../../.controller/application-composition/xsaasr-1/task.md)覆盖原产品及全部跨域结果 | Example原字节历史及自身Drizzle入口已接通，唯一library增量已原生生成并完整审查；disposable fresh/upgrade及重复应用已通过，76张既有表/数据保持；双入口真实业务、四包build/pack与专用仓库外消费已有通过证据。原能力及条件分支须由主控按适用证据统一接收；未覆盖范围明确保留，工具审计另行接收 |

表中两个结果任务是 `structural-outcomes` 的正式聚合入口；主控接收任务归入 `integration`，管理双方协作而不重复分解它们。设计审查是同一结果任务的开始条件，不另建一个只交报告、随后丢失实现责任的任务。原阶段继续保留原定能力和依赖要求，不能从没有列出新任务或历史局部通过推断阶段完成。旧领域记录提供历史证据，不再代表当前委派。

主控 zine 对本表的覆盖和最终接收负责。每次接收均比较原目标、实际契约/消费者、真实结果和剩余范围；任务可以完成明确的有限贡献，Delivery 在其余必要结果未成立时继续未完成。发现局部方案缩减或改变承诺时，先在本 Delivery 和拥有该决定的 Proposal/领域设计中协调，再继续受影响实施，不能靠重写任务验收追认。

模型回写也属于结果：执行负责人提交[渲染与导航](../../runtime/rendering-and-navigation.md)、[Admin 工作区](../../admin-console/client-workspace.md)的实际支持变化；应用负责人提交[服务端与数据](server-and-data.md)、[模块设计](../../engineering-governance/module-design.md)的相关应用/领域合同及各 owning README/native 声明。主控负责合并跨域部分和未实现目标，只有已实施并有适用证据的范围才写为当前支持；已实施范围由下方产品接收证据支持，未来设计提案仍须单独实现与接收。语义不变的领域不要求制造模型改动。

## 当前组合收口（2026-11-10）

当前执行已按用户纠偏回到本 Delivery 的产品结果盘点；动态加载分析器的解释器/原型证明研究停止扩张。产品结果保留，Fallow 按上节已确认的验收拆分另行接收；未完成工具实验不自动成为后续开发任务，恢复入口见[当前总览](../../../.controller/application-composition/xsaasr-1/overview.md)。

用户已授权基于剩余结构问题规划、组队、研究、设计和实施。目标仍为[原 Proposal](architecture.md)：同仓库共享源码，每次显式选定应用独立构建，应用拥有自己的业务、配置、数据历史和交付目标；同一 Product/Admin React 源码支持独立 Vite 和 Vinext 挂载，业务在进程内调用窄共享 service。不是把多个产品放进同一可变全局实例，也不要求发布全部共享包为独立 npm 产品。

当前两应用真实身份/租户/staff/业务、双入口、独立历史、实际 SDK/CLI 消费均有[中央证据](../../../.controller/application-composition/xsaasr-1/central-verification.md)。Starter完整生产和独立开发、Example真实业务及双入口已接收，原生500与六条装配循环的适用修正已复验。原始失败只保留为各自历史输入证据，不从旧报告恢复当前阻塞。

下表保留三个专业结果的归属，其中工程分析另行接收，不再阻塞产品迁移。研究、设计、实施、直接回归及 owning 模型由对应负责人连贯负责。主控协调产品目标覆盖、共同边界和集中接收，不指定领域内部答案、不把 finding 变成文件级任务。

| 完整结果 | 正式Task与专业责任 | 交付成立的条件 |
| --- | --- | --- |
| 应用装配与正式消费合同 | [应用合同](../../../.controller/application-composition/xsaasr-1/tasks/application-contract-closure.md)：最小输入、可选能力、历史存储词汇和正式配置/schema/生成API边界 | 两应用实际消费正确，关闭能力不伪造producer；存储/业务/原契约保留，必要生成与真实受影响流程接收 |
| 独立工具交付（不属本次产品完成前置） | [工程分析](../../../.controller/application-composition/xsaasr-1/tasks/selected-application-analysis.md)：选app图、框架manifest/schema/computed入口、原生审计语义 | 工具协议、持久来源与真实消费另行接收；原始 findings、无 verdict 和覆盖限制保留，当前未完成 |
| 独立应用交付链路 | [独立交付](../../../.controller/application-composition/xsaasr-1/tasks/independent-application-release.md)：选择→固定产物→环境/资源/迁移/并发/度量/purge目标 | Starter承诺保留，Example合法计划指向自身；缺配置/错目标/错产物拒绝，本地和CI可验证，不实际部署 |

应用合同负责人决定业务/API是否需要保留；工程分析负责人决定工具如何表达真实消费；发布负责人决定release原生消费及失败恢复。不能让工具finding替领域决定删除业务，也不能让主控“应收紧”的观察变成必须重做schema的硬命令。内部兼容方案自主推进；发现共同前提被反证时，相关专业owner修订原生合同与所有消费者，主控协调影响并更新有效指令。需要共享文件的短期顺序写入各自Task，不形成全部工作串行审批。

工程分析必须按每个快照真实声明的程序解析，历史映射只指向该旧树实际程序，不借head的角色、源码或成功结果。保留真实未使用、缺失、循环、main/new-only归属和语义完整性；原生错误不能由自制分类或产品命名调整掩盖。详细设计由[分析模型](../../engineering-governance/application-program-analysis.md)拥有。

本轮应用合同已实现并接收共享持久化记录与当前可售目录的分离：历史套餐ID保留text语义，unknown权益摘要fallback与目录恢复/购买拒绝各自保持，SQL/default/history不变。独立原生RPC/client保留，选项仅控制Action信封便利包装，不改变HTTP/Actions准入、权限与完成合同；最小站点身份不要求未安装的API key/OAuth/blog配置。[应用Task](../../../.controller/application-composition/xsaasr-1/tasks/application-contract-closure.md)与owning设计拥有具体消费者；双派生/客户端freshness、直接回归、原生HTTP、双strict与本轮真实浏览器均有中央回执。这一结果的接收不自动完成工程分析或独立交付。

当前工程方案区分编译程序身份、应用专属命名空间与实际调用。共享源码的使用按真实消费判断，工程程序无默认应用；编译适用不授执行信用，每个应用图保留自己的缺失/边界/循环错误。程序集合、实际命令/配置计划与历史上下文必须由同一原生合同和真实消费者消费。

应用消费合同、独立发布的本地机制已接收。主控按产品验收矩阵核对既有证据与真实剩余项。工程分析独立保留完整候选、休眠配置未使用及真正无主执行拒绝，局部组件通过不代替它尚未成立的工具结论。日常状态、剩余问题与下一步只见[当前总览](../../../.controller/application-composition/xsaasr-1/overview.md)，本表完成条件和中央原始证据不随流水重复。

正式发布候选已完成fresh生产build、封存及同一bytes的verify/run/verify；隔离本地D1上ready200/private匿名401/foreign Origin403，27.86s且未重建。Node入口复用已有Vite SSR读取bundler合同，实际双应用入口、缓存、关闭/取消和scoped质量已接收。保留原始失败、工作树WIP与无远端CI/部署的界限；Example仍为本地应用，无远端上线要求。

中央仍统一执行生成、安装、检查、构建、浏览器、SQL和audit；独立源工作可并行，实际检查只在相关输入稳定时运行。保留4310、Stripe listener和演示数据，复用未变范围的已通过证据；不重生成已接收迁移，不触发线上部署、远端SQL、发布或外部通知。各Task的源码交接必须说明改动、消费者、反例、模型更新、待执行命令和限制；主控据实际原生合同和组合行为接收，不以Agent结束代替完成。

## 当前结构性纠偏顺序

[统一解决方案](structural-solution.md)拥有共同设计。前轮按执行到界面完成、应用装配与第二产品、主控合并接收组织；其已接收证据保留。当前产品收口由上节应用合同与独立交付结果接续，工程分析另行接收，原领域记录和下文原阶段保留历史及能力要求，不再按每个报错分派源修补。

| 当前步骤 | 产出与接收 | 可开始/不可推断的后续 |
| --- | --- | --- |
| 整体设计与实施设计 | 主控先给出责任/合同/目标链，两个负责人据此给出原生接口、全部消费者、状态资源模型、变更落点和反例；主控逐份审查并合并共享决定 | 设计相容后释放连贯范围；内部兼容细节由负责人自主决定，不能把设计报告当实现通过 |
| 执行因果与完整实施 | 保留失败图，先判别 native 所有权机制；应用注册、第二业务对象、真实 staff Admin、独立历史和取消按明确合同接通 | 未证明的 native 机制不得靠大改图掩盖；独立且已有可用合同的工作可先行 |
| 源码/真实组合接收 | 主控核对实际 diff、契约消费者、反例和影响范围，再集中运行相应真实验证；固定合并源后执行最终矩阵 | 局部通过只支持对应结果；父任务完成须覆盖原能力、第二应用和交付，不能仅因子 Agent 完成交付而关闭 |

实现设计与当前阶段分别见[执行模型任务](../../../.controller/application-composition/xsaasr-1/tasks/structural-execution.md)、[应用闭环任务](../../../.controller/application-composition/xsaasr-1/tasks/structural-application.md)。当前源码/执行权属由[控制入口](../../../.controller/application-composition/xsaasr-1/AGENTS.md)及当前窗口拥有，不从本文旧阶段反推授权。

## 1. 保持与改变的范围

保持已发布 API operationId/scope、OAuth/key/cookie 身份、既有 URL、持久化表/字段/购买事实、供应商回调、任务身份/时间/幂等、KV TTL 与缓存/授权语义。必要的新增私有 browser HTTP 地址可在同一操作声明中补充。

改变共享代码的拥有者、应用配置与组合入口、客户端工作区的数据传输、生成目标和工程发现路径。内部源码 import 不作为兼容 API：消费者一起迁移，不永久保留逐文件转发。

性能目标是减少连续工作区导航开销并提高开发隔离；首屏、API 次数和资源体积由真实测量比较，不预先宣布 SPA 全面快于 RSC。

## 2. 阶段一：先建立正确的应用目标

先让构建、生成、资源读取和检查接受同一个显式应用上下文。迁移期可先把现有根应用作为一个明确的 legacy target，不急着把整棵 src 搬进某个临时 host 再搬第二次。

应完成：

- 应用发现/选择及 app root、host root、Wrangler/env、schema/history、契约输入、内容、生成/发布输出的统一解析。
- 生成器接受 workspace package export，更新原有 `@xsaas/saas-server/runtime/http/index.ts`、`@/actions` 等路径校验；仍拒绝重复 operationId、route 和不合法上下文。
- public/admin 文档、browser client、Actions、i18n、SDK/CLI 的输出/cache/watchers 按应用隔离。
- setup 计划/执行明确应用目标；现有 `--project` 是产品名，不能冒充目录选择。计划必须绑定正确输入与写入路径。
- 商品与供应商绑定的发布基线先支持原路径到目标路径的连续血缘。缺文件不能静默当作新产品；确属首次发布需有明确目标与状态依据。
- 测试/检查的应用、源范围、D1 fixture、端口和状态目录进入原有监督队列；不另建环境绕过资源协调。

通过条件：A/B 两个目标具有不同品牌、locale、契约和资源选择，连续生成/检查不会读错 Wrangler、覆盖另一应用的输出或混入 admin/browser 私有操作；修改共享契约能使两个目标正确更新。

该阶段不改变数据库或供应商资源身份，不运行 setup 去重新创建既有生产资源。

## 3. 阶段二：用两个应用验证完整复用切片

先抽出共享 transport/operation 与 Identity、Workspaces/Teams、Notifications 中适合形成闭合路径的完整能力。第二个应用应有自己的小业务实体/契约/界面，不能只是换 logo 的同一份演示。

切片包含正式 schema/contract、procedure/controller、service、Repo、默认组合、必要协议适配和现有行为验证。框架入口可暂留根应用，接入同一共享实现；不先复制所有功能到两个应用再去重。

通过条件：

- 两个应用挂载同一 server 能力，直接得到同一套基座接口。
- 第二个应用的服务端业务用例通过注入的工作区/身份等窄 service 能力完成工作，未内部 HTTP 回环或直接修改基座私有表。
- 应用 A/B 的 identity/config、schema 聚合、生成 client 和请求状态不串用。
- 同一 isolate/实例的两个请求拥有不同当前身份/数据库 session，纯 transport 图可复用。
- 一个应用不安装可选模块时，不产生其新操作/UI；必要历史与恢复工作仍有明确 owner。

该阶段决定精确的包 exports 和 native 类型，之后客户端/Admin 与其余领域可以按已稳定边界并行迁移。

## 4. 阶段三：产品与 Admin 的双入口 SPA

先打通一条产品业务路径和 CMS 集合的完整管理路径。CMS 作为 Admin 参考有真实编辑任务、query/history/离开保护，也能暴露从 Actions 到 HTTP 的边界缺口。

步骤为：

1. 从现有实现中分出纯 React 入口及 provider/runtime；Next dynamic/navigation/refresh/Actions 留宿主适配。
2. 为同一个 procedure 补齐私有 cookie HTTP 声明，生成 browser client；选择真实 JSON 输出 schema，保留错误和后效 warning。
3. 接通列表、编辑进入、新建/更新/删除、翻译、版本/恢复、标签、图片/媒体以及账户退出等该任务实际需要的读写。不是只替换一个保存按钮。
4. 为 client/admin 各建自己的 Vite HTML/main/config，连接真实后端并验证 Origin/cookie/认证返回。
5. 将同一个 React 入口接入生产 host client boundary/catch-all；延续现有 locale 与入口准入。
6. 引入统一 query/反馈适配，保留有界分页、取消/竞态、dirty 和导航语义。

通过条件：两个 Vite 前端可分别启动、登录并完成操作；同份源码在真实生产 Vinext build 下完成相同关键任务；SPA 内部导航不发起 Next 业务页面/RSC 请求，深链刷新/404、query、返回/前进、未保存离开和权限变化均正确。

旧的具体 Admin page 在被新路由实际接管后才退出；在过渡表中写清每条路径的 owner，避免静态 page 抢先匹配导致误判新 SPA 已覆盖。

## 5. 阶段四：完整领域、UI 与工程归位

按[迁移映射](migration-map.md)迁移剩余 server 能力及其全部真实消费者。服务、接口绑定、存储与文档作为完整结果接收，不能留下一个跨新旧目录的默认实例环。

| 结果切片 | 完成边界 |
| --- | --- |
| 账户/认证/工作区/凭据/授权 | 原生登录与 proof、管理拒绝、旧 cookie/token/grant、个人/团队访问全部保留 |
| Billing/Promotion | 商品历史/供应商引用、订阅/资产/履约/复核、促销事实、Webhook/replay、恢复任务和管理深链完整 |
| CMS/Content/SEO | 编辑/发布/排期/翻译/FTS、文件/MDX、公开来源、索引/metadata/Markdown/feed/llms/sitemap 一致 |
| Email/Feedback/Notifications | 原生收信/下载、发送与失败恢复、联系意图、不可变通知快照和已读语义完整 |
| Analytics/AI/外部资源 | 开关/readiness/同意、事件/outbox、未配置回退及资源身份明确 |
| Scheduler/Maintenance/平台 | 四类 Worker 入口、租约/重试/TTL、缓存注册/purge 和可信头顺序完整 |
| 通用客户端与 Admin | SaaS screens 和管理功能按需组合；其初始业务数据、交互操作、资源和退出都经过 API |
| 产品专属内容与 UI | 仅存在于该应用目录，替换主题/菜单不需要 fork 基座 |
| 工具/测试/文档 | 新目录被代码生成、lint/type/结构/输入边界、fixtures、Storybook、Inspection 和文档入口实际发现 |

这时再完成 starter 的 host、产品配置、文章、商业目录、schema/history、测试和生成客户端的最终路径落位。共享代码已在 packages，避免把整份旧模板留作各产品的私有依赖。

共享单元测试随模块，跨包契约测试留 workspace，产品 E2E/集成在产品。共享基础 fixture 可复用；产品真实常量、域名、功能关闭分支不能固定为模板值。

根 `src` 最后一个真实消费者迁走后退出；根 commands 只负责目标选择与监督，不再隐式代表 starter。临时兼容命令/桥须有明确退出条件，不保留永久旧私有路径。

## 6. 数据、资源与历史的特殊迁移

### 原产品数据库

原样继承两段现有 migration 目录、SQL/snapshot 与数据库已应用身份；不因文件移动重新生成 initial。迁移目录和本地/集成/E2E loader 同时接通。对现有数据结构的纯路径迁移，期望没有 DDL 变化。

`custom-schema.sql` 的 FTS5 不由 Drizzle snapshot 完整表达。保留 CMS canonical SQL 接入与搜索重建步骤；建空 FTS 表不代表既有文章可以搜索。现有 SQL 默认值不能为了统一新规则顺手移除并触发表重建。

后续基座表升级在各应用自己的聚合 schema 与真实历史上生成/合并合法增量，保留应用额外实体和 snapshot lineage。生成出现 rebuild tripwire 时停止，不手改 SQL 逃过检查。

### 商业与供应商身份

已发布 catalog revision、Price/ref、购买固定定义、Stripe mode/account、Webhook secret、AUTH_SECRET、API key/OAuth prefix 和授权记录都继续代表原产品。搬路径不触发新建供应商资源或解释旧订单为新套餐。

需要验收“正常路径移动通过，篡改旧修订/Price 映射仍拒绝”；只验证当前目录 schema 合法不能证明历史保护仍工作。

### Worker 与缓存

保留 Wrangler 的 compatibility flags、资源绑定、队列/cron、source map/观测策略及 DO v1/v2 增删历史。当前已无 DO 绑定也不是删除旧迁移标签的理由。

当前 fetch 和 queue 在同一 default entrypoint 注册数据缓存；Workers Caching 的 purge 作用域与此有关。不要在目录迁移中顺手拆成另一个 Worker/named entrypoint，假设仍能清除原 fetch 缓存。旧队列消息、原始 ID/时间、重试/延迟 repurge 和 OAuth KV prefixes/TTL 继续有效。

## 7. CI、产物与发布

依赖变化触发所有真实消费者；应用私有变化只触发该应用及共享契约必要检查。root lock、补丁、跨包规则变更由集成 owner 判断全局范围，不能仅靠 git 路径前缀漏掉反向依赖。

每应用的 artifact、输出目录、Wrangler/deploy config、secrets/environment、部署 concurrency、metrics 和 purge 目标一致。当前 CI 的部署后 apply migrations 顺序必须在新方案中显式审计：

- 纯目录变更无新 DDL 时先确认资源与历史未变。
- 有新增 schema 的版本采用兼容性的 expand/contract，按新旧 Worker 均可运行的顺序安排。
- 若变更不兼容，不假定“先部署，再执行 SQL”或倒过来就安全，应拆版本或选明确维护流程。

构建与上传不能同时承担“补做上个版本遗留迁移”的隐含行为。发布固定候选，生产部署继续通过 GitHub Actions；本轮不运行 deploy。

本轮发布负责人从原生源码反证了旧工作流“精确复用E2E产物即可发布”的前提：[E2E环境](../../../tests/e2e/environment.mjs)在构建时将 `NEXT_PUBLIC_SITE_URL` 设为本地测试origin，而原[发布地址检查](../../../packages/tooling/src/operations/check-deploy-site-url.mjs)只检查当前进程环境，不能证明下载产物内嵌的值正确。该发现证明旧发布保证不足，不证明线上实际部署过此产物。测试通过与正式候选身份须分别接收，不能用同一个源码提交掩盖构建配置差异。

正式目标合同如下，实施和实际产物验证仍由[独立交付Task](../../../.controller/application-composition/xsaasr-1/tasks/independent-application-release.md)推进并由中央接收：

- 两应用保留原完整E2E与业务保证；正式候选使用明确应用及生产公开构建配置，排除测试override。生产配置不同就形成独立候选，不把测试字节宣称为生产字节。
- 固定候选关联实际app、源码、有效构建配置、历史与产物身份；publish只下载和复核该候选，不再次构建。候选声明须与真实构建输入/产物一致，单独修改进程环境或元数据不能将本地产物重新标成生产候选。
- 中央验证候选本身适用的构建/运行行为，以及错应用、错配置、测试origin、改动产物和错历史的拒绝。原E2E继续证明其原输入范围，不自动证明不同配置的正式候选。Example可本地验证候选/计划，未配置远端目标时明确拒绝，不自动新增发布。
- 本轮拟采用明确声明且有新旧Worker兼容依据的 expand-before-deploy；迁移失败不得继续部署，部署失败不回滚已写入数据库。多段D1历史不具有整批事务保证，部分成功须保留实际状态并按原迁移机制处理。未经兼容性证明的历史不能仅凭“expand”声明自动执行，不兼容变更仍须拆版本或维护流程。

## 8. 验收矩阵

| 范围 | 真实通过条件 |
| --- | --- |
| 双应用组合 | 不同品牌/locale/功能的 A/B 共享 server 实现，具有独立生成、配置、资源和输出 |
| 契约与 SDK | 原 public/admin operationId/scope 不漂移；各 SDK 正常调用；私有 browser 操作不进入公共发现 |
| cookie/机器权限 | cookie Admin、bearer Admin、team bearer、缺 scope、过期/封禁/撤权按各自策略允许或拒绝 |
| 独立开发 | 产品/Admin 各自 Vite HMR、深链和真实 HTTP 读写；正确代理 cookie/Origin，恶意 Origin 拒绝 |
| 生产工作区 | 真实 host、启用 locale、深链刷新/404、内部导航、query/history、离开保护与保存结果一致 |
| 数据新鲜度 | 取消/竞态不覆盖；登出/换租户清缓存；对象/列表/版本定向更新；后效失败保留 committed 语义 |
| D1 与搜索 | 带历史的隔离数据库不重复执行迁移；fresh DB 可重放完整链；应用业务表不丢失；FTS 与代表内容可搜 |
| 商业历史 | 目录移动仍保持旧 revision/Price 检查；旧购买/Webhook/队列重放使用原定义 |
| 任务与缓存 | cron/queue/email 保持租约/重试/trace/TTL；已登录/私有响应不入公共 HTML 缓存；真实环境验证 purge |
| 工程发现 | 新 packages/apps 中故意构造的越界、无界输入、错误 scope、漏注册被原生规则检出，合法包入口通过 |
| 工具 | setup 只修改所选应用；Storybook 用真实组件；Inspection 同时运行两 app/surface 不抢 socket，生产无插件 |
| 交付 | A 构建失败不清 B 产物；admin 包不混入公开交付；资源/secret/artifact/部署锁一致指向目标应用 |

XSAASR-1 按用户要求由领域 Agent 编写完整单元与集成测试，并从契约、领域模型、作用域和状态转换检查实现；所有测试、构建、安装和生成仅由集成 owner 集中执行。源与生成输入在检查期间稳定，遵守原有队列；不为两套目录并行安装依赖或重新生成共享输入。

最终集成由一个 owner 对合并后的源运行根规则要求的完整矩阵：lint、typecheck、unit；routing/runtime/build 相关的 check:vinext；真实 integration；用户旅程 E2E（在相同测试配置内复用它的 build）。XSAASR-1 的 Fallow 结果按上方用户确认的拆分独立保留，产品完成不再要求其全程序 Complete；本次不为文档和验收归属变更重跑无关构建或审计。此测试构建复用不约束使用不同生产配置的正式候选，后者按第7节独立接收。执行时先确保新目录已被这些命令完整发现。Scoped pass 不代替最终矩阵，也不在每个应用完成时重复启动一轮全仓验收。

## 9. 回退边界

| 变更 | 可回退方式与限制 |
| --- | --- |
| 文件/导入/组合与无 DDL 迁移 | 回到上一完整、已验证的代码与构建候选；不回滚用户数据 |
| 新 SPA/HTTP 切片 | 迁移期保留可选择的旧入口至新流程验证完成，再清理；不能永久双写两套业务规则 |
| 兼容 schema 增量 | 回退旧 Worker 前确认它仍能解释当前数据库；不通过逆 SQL 删除新产生事实 |
| 供应商/Webhook/Queue | 保留旧事件/任务 schema 和幂等身份所需的处理能力，直到寿命与恢复合同允许退出 |
| 多应用生成/构建 | app scoped staging/输出替换，失败只影响自己的候选；恢复不覆盖另一应用 |

基线 `a7815ec` 用于追踪源码与迁移差异，不是部署或数据库快照。真实数据备份/恢复点在需要执行数据变更时依现有 runbook 建立。

## 10. 本轮交付与后续起点

原设计交付了本地 Git 基线与本方案。当前实施以 XSAASR-1 的精确移动表、领域任务和集中验证记录为准，不能以旧设计任务的完成状态代替新实现的验收。

本次执行按用户要求先完成批量迁移，再由领域团队接通应用目标、第二个消费者及双入口 SPA；上述结果与兼容要求继续作为验收依据。
