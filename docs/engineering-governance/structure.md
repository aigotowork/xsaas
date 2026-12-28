---
schema: document
description: Directory size, fragmentation and concise README policy with incremental enforcement
---

# 目录、文件粒度与 README

目录过平、实现过长和文件过碎都是维护成本信号。新增结构按职责组织；先拆语义文件，再按稳定能力分组，只有真实契约与消费者需要时才拆模块。具体判断沿用[模块设计](module-design.md)和[渐进结构](module-design/progressive-structure.md)。不能靠搬文件、压行或添加无意义包装让数字达标。

## 工具分工与阈值

| 问题 | 实现 | 初始策略 |
| --- | --- | --- |
| 单函数决策复杂 | 已有 Oxlint `complexity` | 圈复杂度超过 30 为 error；Fallow 补充认知复杂度与热点 |
| 单文件过长 | `governance/source-budget` | 超过 600 个非空行或 30,000 个 Unicode 码点 warning；一个文件只报一次 |
| 直属文件过多 | `governance/directory-files` | 超过 20 个手写直属文件 warning；README 不计入，不把后代文件累加给父目录 |
| 目录文件过碎 | `governance/directory-fragmentation` | 至少 5 个实现文件且平均低于 40 个非空行 warning |
| README 缺失、为空、过长或引用错误 | 四条 `governance/readme-*` | 每个维护目录都需要 README；按下文规则逐步门控 |

数值是当前模板用于发现值得复核文件的初始预算，不是行业通用标准。2026-11-03 按检查器的维护路径口径抽样了 3,094 个手写 TS/JS/CSS/SCSS 文件：28 个超过 600 个非空行，35 个超过 30,000 个 Unicode 码点，其中 21 个同时超限；合并后是 42 个文件告警，而不是 63 条。超限样本包含 26 个测试/stories 文件和 16 个其他实现文件；61 个 CSS/SCSS 文件均未超限。选择 600 行是给完整用例和 fixture 留出阅读上下文，30,000 码点则补捉密集长行，例如 597 个非空行但有 48,474 码点的 `packages/saas-server/src/modules/promotion/claims/service.test.ts`。`apps/starter/db/schema.ts` 的 992 行 / 50,557 码点是内聚声明表，不因其规模直接推导拆模块。测试里的场景与 fixture 可能本来就需要较长上下文，所以这些结果只要求检查职责和修改路径，不要求拆分或按文件类型设独立预算。

Oxlint 原生提供 `max-lines` 和圈复杂度（见[规则参考](https://oxc.rs/docs/guide/usage/linter/rules.html)），但 `max-lines` 无法表达本规则的 Unicode 码点 OR 预算及单文件去重，因此本仓将其关闭，由结构检查单独拥有文件大小诊断。Fallow 的 `health`/`audit` 提供认知复杂度与热点，本次没有给它另接长度门禁。目录统计、双预算和 README 拥有关系使用 Node/Git 与现有 MDX/remark parser；碎片化候选复用项目已有的 TypeScript AST API，没有新增依赖或自制源码 parser。

目录统计来自 Git 跟踪文件和未忽略的新文件，读取当前工作区内容，包括删除后的实际状态。范围为根目录及 `src/`、`tools/`、`scripts/`、`packages/`、`tests/`、`docs/`、`content/`、`public/`、`.github/`、`.storybook/`、`.vscode/`；中间目录同样需要 README，不以有没有代码或目录大小豁免。

生成目录/文件、第三方 vendor、上游 anti-slop、构建产物、执行证据与临时反馈不作为手写模块治理；精确范围见[实现](../../tools/lint/governance/structure.mjs)。其中 `packages/{sdk,admin-sdk,cli,admin-cli}/src/` 整棵树由客户端生成器重建，入口与运行时副本也属于生成物；维护它们的 `packages/generation/`、`packages/cli-runtime/` 和测试仍纳入。不跟随符号链接，不读取二进制内容。文件预算覆盖维护范围内的 TS/JS/CSS/SCSS，非空行包含注释和 import，字符按 Unicode 码点计；手写测试、stories 与类型/协议源码使用同一预算，`.d.ts` 声明、生成文件和 vendor 排除。目录平均值则排除测试、stories 和声明；手写测试仍计入目录直属文件数和 README 要求。计数差异是明确口径，不是代码质量分数。

Drizzle 的编号/时间戳迁移子目录和 `meta/` 同样由生成器维护，保留 `apps/starter/db/migrations/README.md` 的人工导航；工作台旧有 `tools/design-system-workbench/tasks/`、`verification/` 分别是执行记录和结果证据。不能仅因目录叫 `verification` 就排除：验证码组件、原型下的验证工具源码和长期场景文档仍需维护 README，只有实际执行证据按其归属排除。

碎片化先按原有目录口径发现候选，再用已有 TypeScript AST 精确复核四类源码：只含类型声明/类型导入的模块、只含直接 re-export 的入口、只有一次字面量动态 import 委托的 `MetadataRoute` 默认函数、只含一个 memoized 静态 SVG glyph 和可选 displayName 的资源。只从候选平均值移除这些类别；源码文件预算、目录文件数和 README 要求不变。JSON 保留原始 `implementationFiles`/`averageLines`，以及复核后的 `fragmentationReview.files`、`averageLines` 和逐文件 `excludedFiles` 分类。含常量/规则的 `robots.ts`、页面布局组合、覆盖映射和有分支的 `AssetView` 仍计入；不按 `app`、`contracts`、`icons` 目录名豁免。其他短 handler/factory 仍是人工 review 信号，无法解析不会降级为成功。

## README 的职责与文档位置

README 只承担三件事，内容可以很短：说明目录/模块的用途与边界；说明它依赖谁、由谁使用；介绍直属文件和子目录。目录较大时按文件族分组介绍，整改时再收敛为可逐项阅读的规模。不要复制原生契约、操作手册、测试回执、历史方案或完整业务细节。

具体执行方法见 [README 编写指引](readme-authoring.md)：从真实消费者与依赖定位职责，解释直属结构，再按阅读目的分发到子目录 README、原生契约或拥有者文档。小目录可以合并说明，不强制标题数量；规模检查不替代职责与准确性的审阅。

README 上限为 **100 个非空行、6000 个 Unicode 字符**，任一超限即提示；字符预算防止把长文压成一个段落。语义质量与清单准确性仍需 review，检查器不能证明一句说明正确或 README 列出了每个文件。

内部细节放在当前 README 所在目录的 `.docs/`；整体设计引用根 `docs/`。可链接其他模块 README、AGENTS 和项目初始化入口，也可直接引用原生代码/契约；根 `content/` 内的产品 Markdown/MDX 和 `packages/generation/*-readme.md` 客户端文本模板同样是源码输入，不当作散落的工程设计。项目 README 可以链接到实际的 `.controller/` 过程记录，以及工作台明确排除的 `tools/design-system-workbench/tasks/` 执行记录；这些目录不需要 README，也不会纳入维护目录。检查器只豁免这两个专用记录路径，其他模块 `.docs/` 的私有链接仍会提示。生成器拥有的四个 API 客户端 package README 不适用维护入口的篇幅预算，CLI `COMMANDS.md` 是允许引用的原生生成参考；两者继续检查链接是否存在。不要把细节散落成 sibling `design.md` 或把执行记录当作长期设计。工程文档的外链、页面 URL 和 anchor 不属于本次本地文件检查；Markdown 普通链接和引用式链接由已有 MDX/remark parser 解析，代码示例中的链接不会当作真实引用。

## 渐进门控与命令

用户选择完整发现、阻止新增、逐步整改存量；不建立手工存量豁免清单：

- 新增维护目录缺少非空 README、删除/清空基准中已有的 README，会退出 1。
- 新建 README 的篇幅、本地链接和文档归属违规会退出 1。已有 README 的存量问题完整告警。
- 规模与碎片化始终为 warning；退出 0 只表示没有被门控的问题，不表示目录已经没有治理债务。
- `--strict` 将全部 README 问题变成 error，供目录整改完成后的全量验收；不把规模启发式升级为 error。

```sh
pnpm run check:structure
pnpm --silent run check:structure --json > /tmp/structure-report.json
pnpm run check:structure --base origin/main
pnpm run check:structure --strict
pnpm run lint
```

默认基准为 `STRUCTURE_BASE_REF`，未设置时使用 `HEAD`，用于检查本地未提交与未跟踪目录。审查一个已经提交的分支时须显式传入分叉基准；与 HEAD 比较无法识别该提交自身新增的目录。现有 main push CI 将 `github.event.before` 传给 lint，覆盖一次 push 的所有提交；分支首次 push 没有前序基准时使用当前 SHA，只做存量发现。不要把本地 HEAD 检查当作 CI 基准验证。

`--json` 的 stdout 只包含完整报告（版本、基准、目录指标、全部诊断）；每条诊断包含 `principle`、`suggestion`、`documentation`，人类输出也逐项给出原则、最小修复方向和可定位到规则标题的文档入口，无默认截断。规则名和阈值从 `STRUCTURE_RULES` 自动发现，不另维护诊断名单。`--root PATH` 可检查另一 Git 工作区。参数、基准/Git、文件读取或源码解析失败退出 2；不会静默降为无基准成功。命令只读，不生成 README 或改写代码。根 lint 调用同一命令，现有 verify 和 GitHub Actions 因而继承门控。

存量整改优先核对共享入口的职责和导航，再处理旧 README 的篇幅与文档归属；缺入口时按[编写指引](readme-authoring.md)补齐。目录拥挤或实现过长时，依据调用关系将稳定文件族收回领域或聚合成私有子目录。实际修复通过所属领域检查后再移除告警，不能为了零告警堆积模板化 README。

本轮实际范围、存量盘点与验证限制见[实施任务](../../.controller/engineering-governance/tasks/structure-governance.md)；这里保留长期规则，任务记录拥有运行结果。

## governance/directory-files

- 原因：过多直属文件降低职责发现和局部修改效率。
- 原理：统计每个维护目录的直属手写文件，超过规则对象中的预算产生 warning。
- 覆盖：全部选中维护根、中间目录、文档和测试；包含未跟踪文件。
- 限制：不证明缺少子模块，不把后代数量当作直属数量。
- 修复：按真实责任聚合文件族，或记录合理的框架约定；不机械平分文件。
- 例外：README、生成物、第三方和执行证据按统一口径排除，没有存量路径白名单。
- 验证：`tools/lint/governance/structure.test.ts` 检查边界值、直属统计和排除范围。
- 移除：成熟结构分析器能覆盖相同目录口径和未跟踪文件时替代。

## governance/source-budget

- 原因：过大的单文件会提高定位和审阅行为的成本，但长度本身不证明职责有误。
- 原理：同一维护源码文件超过 600 个非空行或 30,000 个 Unicode 码点时产生一条 warning；两个条件同时满足也只报一次。
- 覆盖：维护范围内的 TS/JS/CSS/SCSS，包括手写测试、stories 与协议/类型源码；空行不计，注释计入，字符按码点而非字节计。
- 限制：不判断内聚性或建议必然拆分；当前抽样有 26 个测试/stories 命中和 16 个其他实现命中，均需结合真实职责判断。
- 修复：检查职责、调用者和修改路径，只沿稳定责任边界拆分；内聚的 schema、fixture 或框架组合可以保留。
- 例外：生成输出、第三方、`.d.ts` 声明、构建产物与维护范围之外的文件排除；不按模块目录名整体豁免。
- 验证：聚焦测试覆盖两项边界、Unicode 码点、OR/单条告警、测试和协议源码，以及生成物/声明/第三方拒绝样例。
- 移除：若未来唯一文件预算能提供相同的 Unicode 码点 OR 语义、范围和单文件定位，由该实现替代。

## governance/directory-fragmentation

- 原因：过度拆成短实现可能增加跨文件导航与协作成本。
- 原理：实现文件达到最小样本后，用非空行的算术平均值定位候选；按源码精确复核后，仍至少 5 个实现且平均低于 40 行时才告警。
- 覆盖：手写 TS/JS/CSS/SCSS；给出实际文件数、均值与阈值。
- 限制：不理解内聚性；短契约、组合和图标可能合理，只告警。
- 修复：检查是否存在同一职责的过度拆分；合理边界可以保持原状。
- 例外：测试、stories、声明和生成物不进入平均值；候选复核还识别 type-only、纯 re-export、无本地策略的单次 MetadataRoute 动态委托与静态 SVG glyph，不排除整个业务目录。
- 验证：聚焦测试覆盖最小样本、均值边界、CRLF 空行、长测试干扰，以及四类源码正例和同行为拥有者反例。
- 移除：已有工具提供相同统计和可解释定位时替代。

## governance/readme-required

- 原因：任何维护目录缺少入口都使新参与者难以定位职责与文件。
- 原理：完整枚举中间和叶子目录，对照 Git 基准判断新增或丢失 README。
- 覆盖：大小不限；新目录与已有 README 的删除/清空门控，存量缺失告警。
- 限制：只证明非空，不证明语义完整；Git 不记录空目录，空目录不纳入。
- 修复：写真实的模块说明、依赖关系和目录/文件导航。
- 例外：统一排除的非维护区域不需要人为补 README；strict 不豁免存量。
- 验证：真实临时 Git 工作区覆盖未跟踪目录、已提交分支基准、删除、清空与修复通过。
- 移除：等价目录文档治理原生接入同一基准与全量发现时替代。

## governance/readme-size

- 原因：入口文档塞入全部细节会增加读取成本并掩盖目录职责。
- 原理：同时限制非空行数和 Unicode 字符数，新 README 违规门控。
- 覆盖：所有选中目录 README；已有超限完整告警，strict 全量门控。
- 限制：数字不能识别冗长语义或保证列表准确，不靠压行规避字符预算。
- 修复：入口保留三类导航内容，将细节移至本目录 `.docs/` 或根 `docs/`。
- 例外：不按模块大小放宽入口预算；详情文档不受 README 预算约束。
- 验证：聚焦测试覆盖长段落、空行、阈值和 Unicode 字符。
- 移除：文档工具提供同等双预算和渐进门控时替代。

## governance/readme-links

- 原因：断链或解析失败使 README 无法承担可执行导航。
- 原理：复用 Markdown parser 遍历普通/引用链接，对照实际工作区文件及目录。
- 覆盖：相对链接、百分号编码、代码围栏排除；生成物仍可作为合法链接目标。
- 限制：不校验外部 URL、站点绝对路径或文档 anchor；不沿 symlink 寻找目标。
- 修复：改为存在的本地目标；生成文件应由拥有者生成，不伪造成功。
- 例外：外部文档由所属维护者校验；旧断链告警不代表被承认为正确。
- 验证：聚焦测试覆盖引用链接、围栏、真实/缺失目标、编码与越出仓库。
- 移除：统一文档检查覆盖源码 README 且支持同一渐进策略时替代。

## governance/readme-location

- 原因：模块细节四处分布或跨模块内部引用会破坏文档拥有关系。
- 原理：检查本地 Markdown 目标位于所属 `.docs/` 或根 `docs/`。
- 覆盖：README 的直接/引用链接；跨模块 README、Agent 和初始化入口可导航。
- 限制：不推断文档内容或允许关系的业务合理性，非 Markdown 资源不在本规则中；`.controller/` 与工作台执行任务路径仅豁免实际记录链接，其他私有 `.docs/` 仍受检查。
- 修复：细节归回拥有者 `.docs/` 或中央设计文档，入口引用对应设计。
- 例外：README、AGENTS、START-HERE 是导航载体；原生源码不视为设计长文；生成的客户端 package README 与 CLI `COMMANDS.md` 由其模板/契约拥有。
- 验证：聚焦测试接受所属/中央文档，拒绝 foreign sibling 文档与跨模块内部引用。
- 移除：成熟文档工具能检查同一拥有关系及正反例时替代。

## 定向目录检查

`pnpm check:structure --changed` 以 Git HEAD 为默认基准选择变更目录及全部父目录；`--base REF` 可选集成基准，重复 `--file PATH` 可限定 Agent 自己的文件。删除与重命名保留旧路径，读取所选目录的全部直属文件，避免只检查修改文件而遗漏同目录预算与 README 义务。全仓文件/目录清单仍用于链接目标，未选目录不读取正文、不做 AST 分析。默认不加这些选项时仍是全量检查。

定向结果只包含选定目录的指标与发现，不能证明其他目录指向已删除目标的链接仍有效。删除、重命名、根配置和跨模块边界修改须在集成时运行默认全量检查。命令、层级与实现导航见[统一检查入口](../../scripts/checks/README.md)。
