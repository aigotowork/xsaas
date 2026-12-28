---
schema: document
description: 多应用原生可达图、仓库消费并集与历史审计的适用模型
---

# 应用程序与仓库静态分析

> [质量治理](code-quality.md) · [工具入口](../../tools/lint/fallow/README.md)

XSAASR-1 已由用户确认[产品与工具分开接收](../development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12)。本页定义分析含义及能力限制，不再为本次产品迁移增加全程序 Complete 前置；解释器/原型研究与未接线模块不构成下一步任务。最后正式审计仍为 exit 2、44 DynamicBehavior、2 NoProject、无 verdict；后续维护了条件 loader 协议，仍待官方运行验证。

根 `tsconfig.json.references` 声明实际 compiler program 集合，包含各应用及真正由仓库维护命令编译的工程程序。compiler 身份、互斥应用 namespace、实际 invocation 是三个独立事实。仓库质量判定覆盖全部真实消费者；只给解析器一个应用程序、却发现所有应用的源和入口，会把未选应用错误解释成缺失导入或 unused。传多个 semantic projects 不能修正这种原生图。

## 导出 lint 的编译引用图

Oxlint 的导出规则与 Fallow 的运行可达图各守自己的证据合同。导出规则从原生 `fileNames` 与精确额外入口读取编译引用，不把“被 compiler 包含”解释成 Fallow liveness。规则的 `programContexts` 是指向既有角色配置的路径，读取同一 `resolve.programContexts`；不是第二份角色清单。root references 仍拥有程序集合。工程配置在根目录不使整个仓库成为 exclusive namespace。显式注解须精确覆盖声明集合，验证 canonical 文件/namespace、互斥和角色形状；旧无注解项目保留原作用域。配置、继承配置与角色源变化使原有进程缓存失效。

每图保持自己的原生 module resolver。应用 compiler 已配置的共享输入沿用各应用独立引用分析的原合同，包含共享测试的静态引用；不把 lint 改成 Fallow 运行 liveness。仅在工程 P 出现的文件则作为共同候选目标，须由本图自身输入、合法精确入口及 import/re-export/原生 loader 引用闭包成为 caller，不能自动在各应用 alias 下分析。另一应用的私有入口也不作为共享 caller。各图再归并精确类型/值使用信用；单程序仍只判断自己的消费者。三程序直接控制同时核对 application-shared 输入继续引用、中性候选不能借 alias、第二应用独有消费、unused sibling、私有导入负控及同进程角色/solution 变化的缓存失效。

真实 Drizzle 生成从应用 database cwd 加载默认 config，其 literal schema 指向原生模块 namespace。导出 lint 识别真实 `drizzle-kit` 的 `defineConfig` 默认导出，按配置目录匹配精确 schema/负 glob；loader 的 `Object.values` 消费该 namespace 的值。它不豁免类型、未转发实现导出或同级 helper；同名 decoy、计算 schema 和不可确定 override 不授信。原生 CLI/插件只消费其约定接口：default plugin registry 不使用额外具名重导出，CLI 同文件调用也不需要把函数公开。没有外部调用的这类导出收回到本地，不用新增假消费者或例外表消除 finding。

## 物理源码、程序适用与活入口

`resolve.tsconfig` 选择本次真实程序，`resolve.programs` 携带同一快照根 solution 的完整声明。`resolve.programContexts` 对该集合逐一注解：`application` 指定非空的相对 namespace，`repository` 没有互斥 namespace。map 不引入新程序，缺项、多项、重复、越界、symlink 别名与 namespace 重叠均拒绝。工程配置位于根目录不使根目录成为互斥应用。只有省略 map 的旧合同沿用 program 父目录，显式无效注解不能回退。

| 输入 | 证明的事实 | 不提供的信用 |
| --- | --- | --- |
| 物理源全集 U | 按原 walker、ignore 与 workspace 规则维护的源码 | 入口、使用或 compiler coverage |
| configured source 集合 P | 当前 TS7 显式配置的实际本地输入，含真实 import 闭包 | liveness 或全部 symbol queries Complete |
| 原生入口候选 `execution_entries` | 原 walker、命令/配置发现与声明产生的全部源码候选 | 实际调用、liveness 或必须执行 |
| 执行覆盖要求 `execution_requirements` | 命令实际加载的文件及显式运行合同需要程序上下文 | 所属程序、使用或 Complete |
| 执行上下文 `execution_context` | 适用调用者实际加载的 root 与可达 loader/import 闭包 | 其他应用的调用或借来的 semantic program |

各图包括本应用 namespace 的全部维护源、其 P，以及真实 native 消费闭包。本应用未被 compiler include 的孤儿仍受治理；共享源按 P 或有来源的消费上下文适用。先保留 U，再传播适用性，最后过滤配置/源/入口并分配图 FileId。缺失、重复、重叠、越界、symlink 别名或不属于声明的程序均拒绝；显式跨应用导入仍失败。`Unresolvable` 保留原 specifier，供 identity、ignore、去重与修复建议使用，不能被原因文字覆盖。

入口和适用性是两个判断。P 中未使用的实现仍报告 unused。私有源码包的 wildcard exports 表示可寻址面，在显式 program scope 下不把所有匹配源变成根，也不以默认 index 补成根。具体 main/bin/exports 与发布包公共 API 继续由原生声明发现，但公共 namespace 只在实际适用上下文获得消费信用。未声明 program scope 的原生兼容行为保持。

包命令中真实 `--app` 选择保留所属程序上下文，不按首个或近邻 program 猜测。路径加载声明通过 `entryConsumers` 指向真实 loader；显式调用模式要求 loader 真正可达，再传播到该声明的入口。Vitest 保留每份配置实际提取的 include/exclude/setup 证据，不以任一配置给全仓测试授信；动态而无法静态证明的 include 不转成默认全仓所有权。named config 发现补齐真实 integration setup。Drizzle 的 schema/out 相对配置目录解析，显式 barrel 只加载该文件及真实重导出，不给同级私有 helper 授信。应用 fixture 生命周期与 documented-domain-contracts 保持精确入口和真实来源；不靠修改业务、SQL 或 public contract 消除候选。

配置候选发现与执行目录分别判断。Vitest 只自动查找标准 `vitest.config.<ext>` / `vite.config.<ext>`；named 文件被分析器发现不代表 Vitest 从其目录启动。包脚本显式 `--config` 保留包 cwd，`test.projects` 加载的配置保留项目目录，显式 `root` / `test.root` / `test.dir` 再按原生规则解析。相同 named 文件在这两种加载上下文中的 include/setup 路径不能互借。

显式 `resolve.inputProvider` 允许同快照的有界 Node 输入提供者补足 computed inputs。仓库提供者解析实际 package/workflow command 的显式应用选择，用本快照 launcher 和已安装 Vite 的 `loadConfigFromFile/native` 导入所选配置并 await factory；不调用 `resolveConfig`、setup/globalSetup 函数、plugin hooks、测试、server 或 pools。各配置独立求值，保留实际 env、cwd、include/exclude/setup、覆盖和命令来源；未调用配置不求值，未知 include 不退回全部测试。启用时，这份完整调用清单取代 Vitest 静态约定根，合法空调用保持空。

API clients 的输入来自实际 builder 共用的 `apiClientBuildPlan({ application, surface })`。所选 SDK/CLI 精确 source entry 是执行输入，SDK 公共 export surface 是发布合同；声明 include 和复制资产不给全目录 liveness。分析不调用 build，不从 manifest bin 反推源码，也不维护第二份入口表。提供者、launcher、配置及纯计划来自本 snapshot；缺依赖或 loader 明确拒绝，不安装依赖或借 head 提供者补 base。

测试 bundle 同样从真实 producer 共享输入。[Worker 输入计划](../../packages/tooling/src/build/promise-context-inputs.mjs) 由实际 runtime helper 与 provider 消费，模块格式和 default Worker 接口来自真实 Miniflare 使用，不从文件名推导。v2 的 `test-loader` 是 producer→target 条件能力边：先进入原 native applicability 固定点，只有 finalized execution context 真正包含 producer，才同时产生 Test 入口和精确 export credit。producer 不成为新 root，不能由 P、native_sources、另一个应用或 target 自己的可达性激活。独立 named importer 使 Worker 可达而 helper 休眠时，default 仍 unused；helper 激活时仅 default 获信用，私有 sibling 仍 unused。API 拒绝 v1 使用此语义，core 也不让 legacy 分支激活它；无 provider 的原兼容行为不变。这里的激活遵守既有模块执行可达合同，不声称函数级分支分析。

中性 lint 导入 Storybook 替换定义不实例化应用。真实 Storybook 宿主向同一纯工厂传入显式所选 context；导出规则传入各 compiler program 自己的原生 resolver，按实际 importer 解析 workspace 投影，缺应用上下文不向 ambient/另一图借用。替换只为值消费补边，精确正则、owner 与当前图内目标约束保留；普通生产目标、type-only 与未消费 preview 导出继续受检。Oxlint provider 只读实际选中的配置，插件 `./`、`../` 相对该配置解析，同时验证 lexical 和 canonical 快照边界；绝对/bare 输入、越界、缺失或 symlink 别名拒绝，不执行插件取证。

复用仓库规则的普通 namespace 政策 fixture 显式选择自身的空 `resolve`，不把仓库的应用 provider 当作通用规则复制。另一个负控须保留该 provider，证明缺 selected/declared program scope 仍被原生以 `FALLOW_PROGRAM_INPUTS_FAILED` 拒绝；这与无 provider 的单程序/普通图兼容行为分别验证。

提供者返回的 canonical root、program、role 回执、调用来源、规则及本地依赖 SHA 经原生验证后进入原有输入/cache 身份；实际 manifests/workflows、计划、配置和 source membership 都参与失效。compiler P 仍不改变 semantic config 的含义；显式 namespace/role 注解另绑定配置身份，legacy 无 map 的身份保留。来源字节变化不冒充 TS compiler 配置变化。`.mjs` 的 value import 保留 runtime 实现身份，显式 type-only import 按声明解析顺序指向 `.d.mts`；声明的成员资格和引用不能授信实现。Vite glob 的 literal `import` 选择只消费指定 binding，保留负 glob、不可达 loader 与其他 export 的 unused。

## 同快照输入与生命周期

工程程序由 `tsconfig.engineering.json` 及其真实 import 闭包拥有：仓库检查、lint 规则与治理、设计迁移和独立性能 viewer。它不把同目录下需要应用选择的生成器或 Stripe 操作变成中性调用。root typecheck/verify 和 CI 实际执行 `typecheck:engineering`，沿原 `COMMANDS/GATES → runStages → run.mjs` 监督链作 noEmit 编译；原应用 typecheck 保留 i18n→单应用 compiler。显式 compiler project 优先于 ambient app，工程配置没有应用 alias。

真实应用命令与检查阶段分别消费 `command-plan.mjs`、`stage-plan.mjs` 的唯一纯计划；`test:clients` 和 unit 的文件发现仍在 effect caller，unit 选择消费显式发现结果。provider 展开同快照 manifest/workflow/pnpm 调用并读取这些计划，不执行 command、stage、setup 或 build。Node 的 option、entry、script argv 分别解析；普通参数中的脚本名不成为入口。实际 Stripe parent 和恢复操作共用子程序计划，viewer 的 build/browser 共用真实 config/HTML 输入。凭据、opt-in、目标隔离及付款/清理约束继续由原操作执行。

初始化向导的实际 `setup:ui → assets.buildWizard` 与 provider 共用快照自己的纯 HTML 输入计划。分析只读取 HTML 的确定模块 src，`/main.tsx` 相对 Vite root、相对路径相对 HTML；模块和 HTML 都进入依赖身份。与 viewer 共用有界加载规则，缺失、网络/计算/inline、越界与 canonical 别名拒绝；不调用 builder、server、plugin 或前端。未调用计划、普通 Node 测试模式、另一个应用及工程 P 都不能激活此 selected 构建。

Checkout 恢复区分 source 和 isolated target 的物理身份，不能由同 app id 或相同相对路径合并。source 主操作只消费 source runner/catalog；共享纯 phase plan 保留 producerRoot、runtime application 和 cwd，catalog 可以来自 source 而运行在 target。真实 runner 调用 target 自己的受守卫阶段接口并使用 target loader；本地 target 操作由该快照自身 manifest、canonical role 与同一 phase plan 证明配置消费，主操作不把外部 target config 改写成本地文件。缺少本地阶段调用时，source config 仍可 unused；没有目标 loader/config 不借 source 或 head。bootstrap 只在原 opt-in、隔离、私密 runtime/run 身份和新鲜状态下运行原 setup；journey/cleanup/reread 使用同一无 setup 配置和严格 target hostRoot authority。编译 P、动态声明与可寻址能力不替代这些调用证据。输入接收不承诺实际 Stripe/D1/浏览器执行成功，原付款、exact Session、清理与 GET 断言不变。

CI 也可在 launcher→supervisor 后直接调用 `node --test`，不能只处理应用命令计划中的 client-test 分支。显式测试模式的 glob 按实际 cwd 与本快照文件展开、排序去重，和 shell 已展开的 argv 一同产生精确 loads；matched source、command origin 和实际 membership 进入原 provider 字节/列表身份。新增或移除匹配文件须改变结果，未匹配私有 sibling 不得授信。缺失 literal、空匹配、计算输入、目录、越界和 canonical symlink 别名明确拒绝；不执行测试取输入，不回退默认全树测试。普通脚本之后的 `--test`/通配参数和 Node option 值仍是数据，测试入口也不触发同名普通 command 的子计划。

发布 workflow 的应用身份沿实际 YAML 数据流传播。[原生输出计划](../../packages/tooling/src/operations/release-output-plan.mjs) 与 CLI 共用参数解析，只有 `plan --github` 产生 app output，真实 writer 消费同一值。provider 不 import effect entry，也不调用会读资源的 release plan。声明为 string 的选择输入只在本快照 manifest 与 native resolver 接受的应用域内实例化；空值只使用该表达式自己的 fallback，非空无效值或空白不转成默认应用。实际 launcher→producer step→精确 step output→job output→显式 needs→consumer env/launcher 逐边传递身份，保留 workflow/job/step/command/output-key/producer-module 来源，实际文件纳入 dependency identity。job/step 改名不改变意义；错误 key、断 needs、环境覆盖、循环和未知表达式不能借 selected program 补值。成功选择不证明 readiness、凭据、远端执行或可发布；Example 缺 release 声明仍保留原拒绝。

docs、治理、lint 和显式工程 compiler 阶段拥有仓库 invocation role，即使由应用 lint 触发也不转成该应用。中性 child 清除 `XSAAS_APP*`、workspace selection 及精确拥有的 application/register preload，保留其他 NODE_OPTIONS、PATH、监督和取消。应用 provider 按 canonical namespace 读取本快照 manifest 身份，再用实际 launcher 选择；中性 provider 不使用应用 launcher。错误/缺失 role、缺依赖或缺 loader 明确拒绝。

调用负控若用 unused 作观测，须先让 subject 在本图有真实适用性；域外源不在 unused 不能证明 live。fixture 可让共享测试同时属于工程 P 和应用 P，再对照工程图仍 unused、工程 provider 无 selected loads、应用图的实际测试消费及仓库消费并集；这只布置控制的编译输入，不给真实工程程序扩域或授执行信用。 无 alias 的裸包导入按原生未声明依赖诊断接收；已有路径映射但被应用 namespace 拒绝的导入按未解析诊断接收。负控核对实际来源和错误级别，不把两类诊断混用。

v2 输入分别保存原生候选、执行覆盖要求、native applicability 和 execution context。coverage 检查所有图的执行要求是否被真实 execution context 覆盖，不检查每个发现候选是否执行。命令解析器保留 runtime 的实际 script/loading flags 和直接工具配置，runtime 脚本后的 `--config` 属于脚本参数，`echo` 引用也不独立证明调用；根脚本、workspace 与 CI 分别保留这份证据及 cwd。原始候选不删除，P 中休眠配置继续报告 unused。命令证据只产生覆盖要求，不单独给图增加 root。

P-only loader、定义、不可达 caller 和通用 supervisor 不能调用其全部 support targets。手工入口、动态加载、包公共入口及原生运行合同仍独立产生执行要求；同一路径的 support/config 候选不能覆盖这些肯定来源。external 先选择实际激活的带来源规则再作原生匹配，保留重叠来源和每份 exclude/setup；全局展示 entry 的单一 source 不承担 ownership。真实输入 root 和可达闭包提供执行上下文，P 不提供。无 provider 或旧 v1 输入继续用完整原生候选作覆盖要求，保留原兼容合同；最终真正无主 execution 仍拒绝。

现有 bounded companion transport 增加 configured-only `program-inputs` 操作，由原生 API/CLI 在图发现前消费。它只打开请求的显式配置，不使用 query openFiles、inferred project 或另一个 program 补洞。session 的 root 与递增 revision 保持唯一；每次 inventory 独立关闭 snapshot/API，避免先前 query 打开的文件扩大 P。

持久 session 的成功响应保持原形状；已验证请求身份的失败返回同一 request ID/revision 与有界 `error.message`，随后关闭语义状态、readline 和所属输入流。正常 shutdown 也释放这些资源，不等待调用者结束 stdin。无可信身份的 malformed envelope 不伪造响应。Rust 先核对身份并要求成功与失败互斥，再分类：可信请求拒绝直接终止并保留原因；EOF、损坏响应或身份不符等传输故障最多重启一次并全量失效。每轮失败保留有界 stderr，取消的 owner 不得重启。默认 timeout 维持原值；配置错误码本身不能证明真实诊断，直接控制须证明开放 stdin 下的退出与 blocking diagnostic，API 负例也须排除 timeout/restart 冒领。

返回证据包含 canonical snapshot root、精确请求 program、effective config identity、本地 source 集合及 membership SHA256。原生消费者核对协议/backend、摘要、配置/源路径和完整请求集合；缺失、阻断、替换、过期文件或越界清单在建图前拒绝。图缓存身份包含该 inventory 和 native closure，源字节继续按原生缓存规则校验。semantic config identity 保持原定义，不把加文件偷换成历史配置变更。

`--no-type-aware` 关闭符号增强，显式多 program 分析仍须读取 P；它不退回全树解析，也不把清单读取冒称逐文件 semantic Complete。原生 protocol manifest/build.rs/generator 共同拥有新增操作，generated-protocol 由原生 generator 产出，维护获取链在补丁后生成；不手工维护另一份常量。

配置发现、执行覆盖和图内语义增强是不同的失败阶段。原生 `prepare_program_inputs` 统一将清单请求、配置阻断与返回证据校验失败映射为 `FALLOW_PROGRAM_INPUTS_FAILED` / `analysis.programs`，CLI check/list 与 API 原样传播；开关 symbol refinement 不改变这一分类。真实 execution 无所属程序仍为 `FALLOW_PROGRAM_COVERAGE_FAILED` / `analysis.programs`，图内语义失败仍为 `FALLOW_TYPE_AWARE_FAILED` / `analysis.typeAware`。三者均 exit2，无有效 verdict；错误码不代替实际诊断。

CLI 原生错误文档保留 `error:true`、`message`、`exit_code` 及可选 `code/help/context`；typed matrix 命令保留其原有 `error:message`、`code/context` 形状。共享 `ErrorOutput` 只增加可选 context，未附带元数据的三字段文档不变；输出 schema 由原生 schema emitter 派生。直接负控须在两种 refinement 模式及矩阵两种程序顺序保留真实配置 diagnostic、无 timeout/restart、无 verdict，不能把配置发现拒绝误记为图内 semantic incomplete。

严格 semantic 拒绝通过既有可选 `help` 保留最终 reconciliation 的 completeness、query ID/status/reason/omissions、确切候选身份与所属程序、项目阻断和容量计数；矩阵加上实际 head/base、所选程序及物理 root。详细 query 最多 64 条，超限明确披露省略数，不能当作完整。one-shot 与 session 使用同一解释，typed matrix binary 原样投影该可选说明；原 message/code/context、exit2 和无 verdict 语义不变。没有 owning project 时明确显示为空，不由 native 可达或另一图补上身份。

动态 uncertainty 在原生产处另保留每 query 最多 16 个不同 source/program/call-site/scope，区分 exact-module import、namespace escape 与 project-wide import。模块缓存保存目标集合，不能吞掉重复 namespace escape 的不同来源。额外来源显式说明采样省略，既有三条 action slots 通过多行文本保留已采集说明与 edit review；不是 reference evidence truncation，也不改变按原因去重的 omission count。native help 原样消费这些说明。诊断文本不作使用、目标域或编辑权限依据。

## 仓库覆盖与消费并集

`fallow-program-audit` 调用原 typed audit 引擎。每个 snapshot 先完成全部 program 的 preflight、native 图与 execution coverage（执行要求并集减去实际执行上下文并集），再按真实可达消费决定仓库候选。剩余 subjects 才在各自适用原图进行 symbol-use 查询与原 requirement 判定，之后作 base/head attribution 和原 gate。独立 single-selected 保留 local 候选；两份单应用 head 是诊断，不是仓库 gate 的额外前置门槛。JavaScript 入口不在 JSON 后过滤 findings。

| 事实 | 仓库判定 |
| --- | --- |
| 应用私有源或符号 | 由所属图判断，真实 unused 保留 |
| 共享文件/导出/成员 | 任一适用图真实消费可消解 unused；仅 P 成员资格或不可达图无 candidate 不能授信 |
| 缺失导入、边界、循环、歧义重导出 | 任一适用图成立即保留，另一图成功不能抵消 |
| U 中无适用消费者的普通源 | 复用原 native unused 扫描、suppression、severity 与 attribution，保留孤儿 unused |
| 真实 execution entry 没有任何可证明 program 上下文 | `FALLOW_PROGRAM_COVERAGE_FAILED`，无有效 verdict，不能静默忽略或硬配程序 |

每图 typed 输出保留 U、native 适用闭包和 execution evidence。内部消费证据来自 reachable importer、精确 binding 或实际 namespace 合同，不能从另一图缺 finding 推定使用。成员信用来自原生 member scan 中可达调用者的精确访问或公共类合同；依赖消费保留 manifest ownership。catalog 及其他无肯定证据的类别保守保留原 finding。各 program 保存 `native_raw`、实际查询后的 `raw` 和 Complete 元数据，head/base 分开。聚合 query 重新编号，原报告编号不变；identity 取各程序有序摘要，原不兼容 warning 保留。各图边不合并，不制造跨程序循环；复杂度/CSS/源码重复仍按原政策检查物理源。

消费证据使用同次分析中预编译的 used-export 路径规则与配置导出信用，复用原生 `UsedExportNames` selector；逐文件只匹配，不重新编译。该生命周期不改变可达 caller、精确名称及 type/value 身份、排除规则、公共 wildcard 合同或 `includeEntryExports` 开关，也不给私有 helper、不可达 importer 或仅被加载的模块成员额外信用。

阶段成本诊断复用 CLI `--performance`；JSON 报告仍写 stdout，计时写 stderr。配置阶段包含 inventory、provider 和 applicability，不能误算成最终 native analyze。消费扫描的可选 debug 记录分别披露规则编译与逐文件扫描耗时及数量。typed matrix 仍在整批完成后输出报告；空报告或超时都不构成零 findings、Complete 或有效 verdict，也不能据此指定某个快照、查询或阶段为原因。修复已证实的重复工作后，须用有界实际调用区分剩余成本，不将效率修正直接当作产品门禁通过。

side-effect import 证明模块加载，不单独授信其 class member。验证这一边界须核对全部实际入口及来源：手工 `entry` 叠加自动入口，未声明 program scope 的 workspace 仍可由 `main.ts` 等默认入口执行真正的成员调用。直接控制应同时保留 side-effect-only 阴性、可达调用阳性、不可达调用阴性和合法自动入口阳性，不能为模拟单一消费者关闭原自动发现。

候选归并只缩减 symbol-use 计划，不缩减独立请求的 API-surface/type-coupling 范围。B 对共享声明的真实消费可消解 A 的 local-unused，使仓库不再请求该非候选；这不把 A 的 partial 改为 Complete，也不借 B 的 identity。最终仍需查询的 dynamic、未知身份或无项目 subject 保持实际 partial/unavailable，按原 Complete 拒绝。

引用扫描完整性、真实使用、有意提供 API、自动编辑权限分别判断。注释本身既不是漏失引用，也不是消费者。健康 configured program 中 exact subject 的完整零引用扫描可返回 Complete 与 `confirmed-no-static-references`；附着注释只使 typed `closed_world_eligible` 编辑权限为 false，不添加扫描 omission/reason，不删除或降级 unused。真实 dynamic、unknown、项目诊断、容量或覆盖遗漏仍按原规则拒绝 Complete。`AttachedComment` 旧枚举保留供历史结果解读，当前仅有注释的查询不再制造该 gap。

重导出 subject 是本文件的精确 export anchor；checker target 继续拥有 binding/引用身份。注释审查与 UTF-8 edit guard 跟随该 surface，不能继承被转发实现的文档或把 origin 的直接 import 记成 barrel 消费。直接 type/function、变量及 binding 的 export statement 与 class member 保留其自身说明的编辑保护。guard 的 span/hash 证明文本身份，不授编辑权限。`CfContextKey` 的既有 app/tooling 具名类型合同保留名称、导出及说明；没有肯定消费者时保留真实 unused，由原 base/new-only/severity 门禁判断，可能得到有效 FAIL。Account 则通过显式 `AccountRecovery` 提供参数合同；未承诺的深层 `ForgotPasswordCommand` 具名导出收窄为同文件接口，原字段、JSDoc、能力和调用签名保留，不外推其他导出。

native 使用原 Oxc 解析和 export/comment attachment，按文件一次建立来源审查；无 semantic/default/no-type-aware 的 export/type 报告也将需审查或未知来源的 typed fix permission 置 false。真实 unused、severity 和 graph caveat 不因此改变。语义 pass 只缩小原生 export/type 编辑权限，Complete 不重开已禁止的动作；class-member 仍需原精确身份、span/hash、可达性和受支持声明门槛。统一 `MutationEvidence` 将导出/类型及 class-member 各自的 typed fix permission 与 graph caveat 合并交给实际消费者，缺失权限也拒绝；其他类别原有显式确认政策保持。CLI 保留完整 finding wrapper 到文件级拒绝原因记录之后：合并同文件所有 caveat，按原 off-graph、缺失导入、分析不完整的顺序记录 skip，再逐候选问 typed 编辑门槛，不能先过滤候选而丢掉 JSON/quiet 的保留说明。实际 export 编辑器与 LSP WorkspaceEdit 再共用原生 selector 复核当前源码；MCP/agent 读取同一 typed action。来源坐标遵守原一基行号、零基 UTF-8 byte column：缩进不折算成视觉列，line=0、空白列或越界坐标不自动回落到首行/下一个 export。来源与编辑区间都有效时，空格/tab/非 ASCII 空白的合法编辑保留原缩进与 LSP UTF-16 转换。说明字符串只解释，不作权限判定；注释不伪装为 graph caveat 或 semantic omission。直接控制分别证明扫描 Complete/真实 unused 与禁止编辑，并保留无注释阳性及 dynamic/unknown/no-project 阴性。

源码删除权限不约束用户显式确认的非删除配置动作。duplicate-export 的 `ignoreExports` 修改继续消费原生真实歧义，保留来源说明与源码；不同显式别名是合法命名空间，不能为触发配置写入改判为重复。配置写入、BOM 和 symlink 控制必须先具有真实碰撞，且证明修改实际发生，不能用本就无 finding 的输入宣称写入兼容。输出 schema 的结构和语义说明均来自原生 emitter；结构比较会省略 description，因此引用/编辑语义的说明另与原生派生结果比较，不手写或沿用旧的 comment-as-gap 说明。

实际 Vinext dev/build 由共享命令计划进入 provider，使用已安装 Vinext 的参数/root 解析与默认 Vite config 优先级，按真实 cwd/override 选择本快照 canonical 源码。只授该配置的 default loader 合同，静态 import 再提供具体 binding 使用；不求值配置工厂、plugin hooks 或构建。该 native 闭包可能超出另一个程序的 P，仍须先作仓库肯定消费归并；单独的域外 candidate 保留 no-project，不能扩 P 或借别的程序的 Complete。休眠配置、未调用构建、foreign namespace、symlink、不确定路径和未知参数均不获得消费信用。

原生 entry 的 support 来源也携带数据配置引用，不等于源码执行。覆盖要求及执行上下文必须用原生图路径解析对应到 U 中的源码模块；JSON 等数据配置仍由原生插件与快照自己的 configured inventory 验证，不被补成源码或借此授信 liveness。源码形式的配置和 support 脚本若有真实加载入口，仍须有程序上下文；不能按文件名或 support 角色整体豁免。直接控制同时保留休眠配置的 raw/P/unused、真实命令无主拒绝、重叠运行声明、程序顺序与历史无 provider 分支。普通 U 孤儿继续按原 unused 与新旧归属政策报告。

## 动态加载目标域与证明边界

本节记录 Fallow 工具实验的适用边界，不是多应用产品功能或后续开发计划。该研究已停止，当前行动只见[主控任务](../../.controller/application-composition/xsaasr-1/task.md#当前工作)；源码、产物与未接收范围见[工程分析任务](../../.controller/application-composition/xsaasr-1/tasks/selected-application-analysis.md)。

原生引用合同要求检查各自 owning program 的已知引用、namespace escape 和动态加载缺口。Complete/confirmed-no-static-references 不证明运行时绝对无消费，也不自动授予删除权限。一般 JavaScript 效果或开放 Plugin 类型本身，不应被追加为全程序不完整的理由；已知 computed import、漏边和本地回入也不能因此忽略。

原仓库审计暴露五处非字面量 import：

| 来源 | 原审计无法确认的材料 |
| --- | --- |
| 配置测试的 Vite 内存产物 | 最终生成代码及其实际加载关系 |
| Vite 配置选择 content config | 所选应用路径与实际目标 |
| Blog 测试的临时 MDX 文件 | 最终 writer、文件及所选 runtime |
| Checkout target launcher | 目标快照自己的入口与解析材料 |
| Inspection 外部插件 | 实际选择的安装及解析材料 |

这些是工具覆盖限制，不是产品缺陷清单。对部分真实源码切片的局部控制已有通过证据，但没有新的完整仓库审计 verdict。

后续实验增加了 optional load_inputs/native AST 材料、有界 selector 求值、shared-object 来源和 generated guard 后置条件验证。provider 材料、canonical identity、fresh hash 或函数名本身都不是语义许可；已证明的本地目标应与 literal/finite import 共用原 namespace/re-export 处理，不要求目标 inert。

默认 provider 已移除实验 `projection_sources`，依赖身份和调用材料仍保留，未知字段继续由原生严格拒绝。GitHub run 44886614419 曾在持久工具拒绝 provider 的 `test-loader` 后停在夹具、未到仓库审计。当前原生协议仅接受 v2 的单一 literal Worker 和 default binding，并复用 finalized execution context；此变更本身不代表仓库审计已恢复。维护目录的 load_inputs 实验不属于默认可重建工具链，局部 fixture 结果不授予新能力或消除动态缺口。协议交付一致性、分析覆盖和原政策仓库结论分别接收。

该实验尚有未完整接收的边界，且维护源码未完整持久为正式补丁/产物。不得把局部通过写成全项目 Complete，也不得从本节恢复 prototype/解释器/MDX/外部 namespace 的继续实现。旧设计讨论、反例、命令和实际结果保留在[中央证据](../../.controller/application-composition/xsaasr-1/central-verification.md#conditional-test-loaders-workflow-selection-and-dynamic-source-diagnostics-receiving-2026-11-11)；后续先核对项目必要性与改动处置。

## 历史程序与完成性

head/base 各读自身实际 Git tree 的 references、context map 和 provider；单应用 base 即使没有路径映射也重读本快照并清除 head 注解。旧非 solution root 只有具有 compilerOptions 和非空 include/files 才识别为独立程序，旧 root 到新 matrix 时只分析一次。旧树缺当前路径时不借 head 文件、不退 Auto、不换 base；未知 shape、漏选程序与无效映射拒绝。单应用 `audit.baseTsconfig` 保持显式旧树映射，仓库 gate 使用各 snapshot 真实程序全集。role-only 或 namespace-only 变化影响 cache/配置兼容身份；没有 semantic queries 的 deferred 标记仍保持原义，matrix 摘要另外保留完整角色集合。

每个程序对最终实际请求满足自身 semantic requirement；Complete 不能跨图转移。实际肯定使用和 query 完整性分别判断，有引用仍可能因动态行为 partial。Complete 检查 config/program/syntax/bind 阻断诊断及实际请求的 queries，不承诺所有 TypeScript semantic diagnostics 为零。缺失 import 可以在 query Complete 时保留 native finding，并令 verdict fail；不能将它虚构为工具 fatal。真正阻断的配置在 inventory 阶段已拒绝，不再先产生图或借健康程序抵消。工具 exit2 没有有效 verdict，缺失 findings 不能解释为零问题。

## ESM 导出与补丁来源

独立 ESM 模块导出同名 factory 合法，直接、别名和 namespace imports 不会合并它们的导出命名空间。duplicate-export 检查消费原生 effective export index 中可达 surface 的真实歧义，沿 ambiguous 中间 barrel 追溯全部 canonical bindings，并按歧义 surface 的名称报告实际声明位置。显式别名可能把不同声明名汇到同一 surface；相反，同一声明的多条转发路径不产生新 binding。普通声明沿用其原始导出名的 ignore/suppression 策略，namespace 对象绑定沿用所在模块 re-export specifier 的策略和位置。无需重命名生成的 `createContext`，也无需全禁该规则。

显式声明只遮蔽所在模块的 star 来源，不能全局剔除所谓 overlay。`wrapper` 自有 `helper` 且 star 导出 `core` 时，它的 `helper` 与 `core.helper` 是不同 binding：

| 外层导出 | 原生结果 |
| --- | --- |
| 同时 star 导出 wrapper 和 core | helper 歧义，保留两个真实 origin |
| 再显式从 wrapper 导出 helper | 外层显式绑定遮蔽 star，helper 唯一 |
| wrapper 没有本地 helper，仅转发 core | 同源 diamond，helper 唯一 |

不同显式导出名、正常 barrel 链、各自唯一的 type/value namespace 均合法；不同 namespace 对象被 star 导出到同一个外层名称则仍可能歧义。动态加载某个同名导出不证明本地声明就是其 binding，不能据此删除冲突参与者。原生循环检测独立保留。直接回归的 re-export 必须在 graph 构建前进入 ResolvedModule，使有效导出索引、边和可达性来自同一输入；建图后追加边不能证明这些语义。 集成 fixture 同时保留独立 namespace 的原始消费者和真正汇合 star 导出的 host；ignore 或规则关闭的阴性必须有同输入下的真实歧义正控。Metro 的合成 sibling 可达边保留各平台文件，re-export binding 仍来自原生选择的单一来源，不能把未参与该 surface 的家族 base 文件当成声明位置。未启用移动框架时，平台后缀只是文件名；直接别名导入合法，实际 star 汇合才产生冲突。

工具来源由 `upstream.json` 的精确提交、archive SHA、Rust 版本、native/semantic 补丁顺序和 TypeScript lock 固定。它是兼容源码构建，不是官方未修改发行版。TS7 `BindingElement.name` 原生类型可选；semantic binding 补丁只保护缺失字段，并保留空位、嵌套解构、真实 unused 与错误列反例。

直接输入、历史程序、矩阵、命名空间 fixtures 和 API 控制分别验证这些合同。CI 从同一个真实构建 artifact 执行仓库门禁并留存原始报告。源码接入、局部控制或构建通过都不等于产品审计通过；实际接收结果由执行 Task 和集中验证记录拥有。
