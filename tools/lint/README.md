# Lint 实现

集中维护仓库静态检查的规则、插件与诊断。命令、Git 范围选择和超时编排由 [`scripts/checks/`](../../scripts/checks/README.md)拥有；规则原则、覆盖和例外由[工程治理文档](../../docs/engineering-governance/README.md)拥有。

| 目录 | 职责 | 配置/调用方 |
| --- | --- | --- |
| [oxlint/](oxlint/README.md) | 项目 JS/TS/TSX 规则与完整导出引用分析 | 根 `.oxlintrc.json`、继承它的本地配置 |
| [anti-slop/](anti-slop/) | 固定版本的上游类型规则，保留来源与更新方式 | 根 Oxlint 插件注册 |
| [stylelint/](stylelint/README.md) | CSS/SCSS 设计值与资源规则 | 根 `stylelint.config.mjs` |
| [governance/](governance/README.md) | 目录、规则文档契约及原生诊断指引 | `scripts/checks/governance/` 与原生 lint 包装 |
| [fallow/](fallow/README.md) | 显式应用程序、原生解析/发现兼容补丁及历史程序输入 | 原根政策与明确提供的源码构建 binary |

测试与实现共置，由现有 unit 配置发现。新增规则复用所属原生工具和配置，不创建另一套扫描、注册或文档清单。领域检查（翻译、商品、组件指引）仍留在其拥有者，由统一阶段入口调用。

## Fallow 输入边界

原生配置由根 [`.fallowrc.jsonc`](../../.fallowrc.jsonc)拥有。已确认的接口是 Fallow 3.39.0 随包 `schema.json`、输出类型声明与 `--help`；升级时先复核该版本的原生接口。Fallow 不在项目依赖中，`pnpm exec fallow` 不保证可用；使用已安装或缓存的明确版本，不让验证隐式下载依赖。

`workspaces.patterns` 复用 [pnpm 工作区声明](../../pnpm-workspace.yaml)的全部模式，包括独立 API client generator 工具链，并补充 `scripts`：该目录的 `package.json` 设置 ESM 作用域，仍需要进入 Fallow 的工作区发现。该包是 `private` 内部工具，依赖继承根 manifest 声明，不复制成一份发布包依赖。这个配置不改变 pnpm 工作区。原生工具从 root/workspace package scripts 等命令发现入口；`entry` 与 `dynamicallyLoaded` 只为已经发现的文件建立根，不能让隐藏目录自动进入文件遍历。真实的路径加载由现有精确声明保留，生成客户端和 vendored 导出的既有例外不变。

原生 `framework` 声明补足静态解析看不到的路径消费者：监督器参数中的子进程、Vite 工作台 HTML、离线 renderer 的 stdin 源、Storybook wrapper、Vitest globalSetup/局部浏览器配置和 TypeScript 正反例。独立开发的配置/globalSetup、组件指引生成器和 Storybook builder 的 `viteConfigPath` 使用 `support`；API Key/React 运行时浏览器、原生 Node host 和独立开发 case 使用 `test`。它们导入的 helper 仍靠真实边获得可达性。精确入口由根配置维护，不把同目录的历史验证脚本或所有 exports 一并放行；新增路径先核对实际命令、配置、HTML 或生成器消费者。

所选应用的 `apps/*/server/contracts.ts` 也是 `support` 命名空间：实际 Actions/OpenAPI 生成器通过 Vite `ssrLoadModule` 加载其 public/admin/browser 注册。这个声明只给完整路径加载的合同入口及其真实依赖信用，不为所有 app config/generated 文件建根；内部未使用的 sibling/helper 仍须报告。

Fallow 的原生默认遍历会跳过 `**/build/**`，根配置仅用 `!packages/tooling/src/build/**` 打开实际维护的构建源码。不能将历史隐藏目录的行为推断到所有机器路由：原生回归显示两条 `.well-known` route 默认已发现；声明真实 Next host 工作区后，其原生插件提供入口身份并给完整 public-site 依赖链使用信用，无需隐藏路径例外或手工 route 根。`tsconfig` 的隐藏路由 include 仍是编译器与 Oxlint 的独立输入修复，不能推断 Rust walker 的结果。保留默认输出忽略、生成客户端排除和历史目录边界。

当前 `.controller/` 保留实验、试点门控和验收驱动，正常 package 命令、配置与维护工具不导入这些源码；维护中的实现属于 `tools/` 或 `scripts/`。Fallow 默认跳过隐藏目录，因此历史驱动中的消费者不在图中。不要批量纳入归档，也不要为消除 `skipped-source-dotdir` 增加忽略。若以后确有维护中的隐藏源码，原生接口要求精确的 `ignorePatterns` 否定例外来打开发现，再声明真实入口；仅增加 `entry` 无效。

删除候选必须结合原生 `workspace_diagnostics`、`reachability_caveats` 与实际框架、外部、生成和动态消费者判断。audit 的发现诊断位于 `dead_code.workspace_diagnostics`；工作区列表位于 `list --workspaces` 的顶层，不能用 standalone dead-code 未报告某个工作区诊断来证明其不存在。未配置 boundaries 或 rule packs 表示未测量；估算覆盖不等于运行覆盖。

唯一的 `ignoreUnresolvedImports` 精确项 `./v8-natives.js` 对应 [原生Promise回归](../../packages/tooling/src/build/promise-context.test.mjs) 传给Miniflare的真实内存模块；它含V8专用语法，不是缺失的磁盘文件。此项只排除该specifier的缺文件诊断，不提供可达性或使用信用。原生policy fixture保留未声明时的正例，以及另一真实缺失模块始终报告的负例；不通配虚拟路径或忽略整个fixture。

门控以 `gate_outcomes`、每项 `introduced`/`effective_severity` 和 `attribution.gate` 为准。`new-only` 相对报告中的 `base_ref` 判断新增，自动选择的远端 merge-base 可能覆盖整个开发分支，不能把 introduced 数量归到当前未提交修复。`incomplete-import-graph` 是可信度限制，不是 error 规则自身；修正输入后仍须保留真实新增 error，不能通过换基线、提高阈值或改为 review/brief 来声称审计通过。生成导出、同名 facade 和未使用类型需由源码/生成器所属领域核实；一个未配置的检测器或 warning 不等于真实产品缺陷。

[`fallow-inputs.fixture.mjs`](fallow-inputs.fixture.mjs)是显式运行的原生输入回归，不加入普通 unit 自动发现。它创建临时 Git 根并跟踪隐藏源码，验证未声明/已声明的 scripts 工作区、公开/私有工具包的 ancestor dependency 继承、监督器参数和精确路径入口的传递依赖、隐藏历史源码仅声明入口仍被跳过，以及单文件否定例外可以保留其真实消费者而不扫描历史目录。实际 `build` 路径导入可见 witness，默认 build 忽略使该边缺失，精确例外必须恢复使用信用。另两条真实机器路由在 host 工作区声明前已发现但未使用；声明后原生 Next 插件必须使两条 route→barrel→service→witness 链可达，真正未使用的构建文件及 service/helper 导出仍报告。它还检查声明的真实入口存在及其 support/test 角色，独立验证合同 loader namespace 的正例与私有 helper 负例。

同一 fixture 保留两个应用各自的 `tsconfig` alias、真实相对边到同一个 shared module、该 module 内的 `@xsaas/app` 导入，以及 Host→所选 Admin→React peer 包的 manifest 形状。显式 `resolve.tsconfig` 经 Oxc Manual 选择实际 extends/paths，匹配但缺失的目标必须 unresolved，不能从 TypeScript 插件的全局 alias 表回退到另一应用。所选目标、未选 unused sibling、两个跨应用 missing-target 和无效 program exit2 均有断言；Host 信用只来自自身声明 Vinext/plugin-rsc 的 manifest 以及已安装包的 React peer，真正无 peer 的 unused dependency 保留。Drizzle 具体表的导出必须被 native schema 字符串消费，导入的私有 helper 中未使用导出与同级非 schema 文件仍报告。两应用真实生成器以 databaseRoot 为 cwd，原生 `schema:"./schema.ts"` 表达这一事实，不生成 SQL。

这些控制由[明确披露的源码补丁](fallow/README.md)接通，中央已收到真实 before/after：缺失 Example alias 曾错误信用 Starter，guard 后同一 fixture 通过。未补丁官方 binary 不具备此输入，单设 `XSAAS_APP` 或传双 type-aware project 不修复原生图。fixture 不替代仓库整体图、迁移身份或运行时覆盖；命令、原始输出、状态和耗时写入 stdout，finally 删除临时根。每个子命令最多 30 秒、解析单线程、无缓存；显式program通过锁定companion读取真实configured inputs，不执行symbol queries。

```sh
node packages/tooling/src/application/run.mjs --app starter -- node scripts/checks/run.mjs 90 node tools/lint/fallow-inputs.fixture.mjs /absolute/path/to/source-patched/fallow
```

共享工作区按既有检查窗口调度此命令；入口只读取根配置中的工作区声明，原生分析始终使用临时 `--root`。这项局部证据不替代整体集成门控。

[selected.mjs](fallow/selected.mjs) 从实际根 solution 选择程序，并在原生发现前隔离其他应用命名空间，保留完整物理源码覆盖，各图按真实configured inputs与原生消费上下文纳入共享源。它拒绝不支持该输入的 binary，透传原生状态。单应用历史映射 `audit.baseTsconfig` 只读取旧树真实程序；[历史回归](fallow/baseline.fixture.mjs)保留缺失映射、严格 semantic、新 finding 与无效路径控制。

正式工作流由 [build.mjs](fallow/build.mjs) 固定 archive、补丁、编译器及 semantic lock，并消费同一个 artifact。[audit.mjs](fallow/audit.mjs) 读取 head/base 各自声明的完整程序集合，调用原生 repository audit：共享 unused 按适用消费并集判断，缺失导入、边界和循环逐图保留，不合并边。[矩阵回归](fallow/program-matrix.fixture.mjs)覆盖这些保证及旧单 root 到新多程序的历史归属。每程序原始报告和 Complete 信用分别保留，缺失程序拒绝；[适用性回归](fallow/applicability.fixture.mjs)保留P不授予liveness、private wildcard/公开namespace、真实Vitest/Drizzle/Node loader、孤儿unused与无归属execution拒绝。即使关闭symbol增强，显式program仍读取P；缺失或阻断配置在建图前拒绝。源码接入不代表产品审计通过。专业模型、来源及限制见[应用程序分析](../../docs/engineering-governance/application-program-analysis.md)和[兼容工具入口](fallow/README.md)。

## Fallow 公开命名空间

上游 3.39.0 以共同 importer 连接同名导出的 heuristic 会误报合法 ESM 模块。兼容补丁改为只连接同一 effective re-export binding 的真实歧义。直接、别名、namespace imports 和不同导出名均合法；原生 rule severity 保持，真正的 ambiguous star re-export 仍报告。入口角色继续表达路径加载和公开消费合同。

根配置按实际入口声明角色：生成的 `use server` Actions 是独立运行接口；[语义素材家族](../../docs/development/design-assets.md)是相对于物理 glyph 的公开 namespace；[四个 i18n 模块](../../docs/i18n/routing.md)分别提供 client、request、explicit-locale 和 navigation API。这些使用 `runtime`。Storybook effect replacements 对应 [`aliases.ts`](../storybook/aliases.ts)的确切模块替换，包括 workspace Actions、auth、i18n、stats、Studio 和 Turnstile 命名空间；生成消息描述符由 `packages/tooling/src/i18n/client-usage.mjs` 按文件枚举；这些使用 `support`。生成器和领域文档拥有它们的全部导出契约，不能仅因候选数多就把其他内部模块加成入口。

`documented-domain-contracts` 仅列确切公开模块，不用 all-index glob。无内部 importer 不撤销已承诺的 capability/注入端口/擦除类型。路径唯一维护在根配置，依据见 owning README/原生声明：

| 模块边界 | 合同入口；同时核对每个模块的 README/原生声明 |
| --- | --- |
| CMS capability/model/Repo | [服务协作](../../docs/admin-console/cms-service.md)；Tiptap extension 的共置 AGENTS 与 React NodeView 是不同 API |
| Admin/平台/身份/通信/content | 每个确切 index 的原生导出和 owning README 明示能力、依赖及值类型；独立 contracts 模块须有直接文档承诺 |
| Analytics、Promotion | [Analytics](../../docs/analytics/service-composition.md)、[Promotion](../../docs/promotion/service-composition.md)服务组合及各子目录的入口声明 |
| Billing、Teams、Workspaces | [Billing](../../docs/billing/service-composition.md)、[Teams](../../docs/identity/team-service.md)及纯 model、provisioning、Repo 边界 |
| Editor hook | 每个控件的 AGENTS 指定 import/signature/用途，如 [heading](../../packages/ui/src/editor/controls/structure/heading-button/AGENTS.md) |
| Content transport | [独立 roots](../../docs/development/contract-driven-migration.md)：browser/public 各自注册不同 operation/准入/DTO，调用同一 Docs Service |
| Database discovery | [发现契约](../../docs/data/inspection.md#repo-查询发现与唯一事实源)：三个 Repo、五个 schema provider；根 schema 是派生集合与 parse API |

内部编排文件和 sole-use 私有 wrapper 不是 public namespace。CMS cache 入口是 `index.ts`/`server.ts`。数据库原有 duplicate/missing/extra capability、非空/唯一 ID 检查保留；fixture 不验证这些产品行为。

[`fallow-policy.fixture.mjs`](fallow-policy.fixture.mjs)保留合法同名 Action、factory、i18n、effect、transport、editor 和 discovery 模块；它们在声明入口前后均不应被当作导出歧义。真实 `export *` collision 在两次分析中均保留。实际 alias 模块的七个值仍需准确 support namespace 才获得使用信用；公共 facade/type、私有 unused type/module、虚拟 V8 模块与真实缺失目标控制保留。两个 native 命令必须 exit1，fixture 断言成立才 exit0。

```sh
node packages/tooling/src/application/run.mjs --app starter -- node scripts/checks/run.mjs 60 node tools/lint/fallow-policy.fixture.mjs /absolute/path/to/installed/fallow
```

## 定向原生复杂度

**`fallow health FILE` 仍会建立完整项目图。** 领域任务使用 [`fallow-health-files.mjs`](fallow-health-files.mjs)，并先遵守协调者对检查窗口的安排：

```sh
node scripts/checks/run.mjs 60 node tools/lint/fallow-health-files.mjs /absolute/path/to/installed/fallow packages/saas-server/src/modules/cms/configuration/zod-to-field-config.ts
```

可追加多个确切文件，目录、glob、缺失或仓库外文件会被拒绝。helper 只复制这些完整文件及未改写的根配置到 disposable native root，保留路径、嵌套/箭头/JSX 语法上下文；不复制依赖或整个仓库，不安装包。原阈值、规则和已有排除保持原样；漏扫选中文件、无函数或 parse degradation 会报错。native JSON 原样写 stdout，`--complexity-breakdown` 给出决策贡献；stderr 的 `structural_findings` 使用原生 `exceeded` 区分词法/文件预算发现与仅 `crap` 的发现。

helper **保留原生退出码**。临时图没有真实测试/依赖可达性，standalone health 的 estimated CRAP 可以使 native exit1，即使 `structural_findings: []`。这只证明所选完整文件没有原生结构阈值违规，不代表 CRAP、覆盖率、imports、行为或完整 audit 已通过。不得为了返回0而提高/关闭 CRAP、伪造 coverage 或改成 report-only；行为另由领域定向测试验证，完整图门控由集成负责人执行。
