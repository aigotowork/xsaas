---
schema: document
description: 启用的项目规则说明、生命周期和可执行文档义务
---

# 规则说明与生命周期

> [文档地图](../README.md) · [领域入口](README.md)

每条启用的项目自定义规则以 `## namespace/rule-name` 为独立说明，包含下列八个非空字段。领域文档可承载规则，不要求每条规则新建文件。检查从实际根 Oxlint/Stylelint 配置及 overrides 发现启用的 `project/`、`anti-slop/`、`design-system/` 规则，并从结构检查器的启用规则对象发现 `governance/` 结构规则，不另行维护需要人工添加名称的自定义规则名单。重点原生 `complexity`、`max-lines`、`curly` 在启用时也受八字段检查；当前 `max-lines` 已关闭，由[结构双预算](structure.md#工具分工与阈值)替代，本地保留停用依据。其余原生规则使用官方说明和[项目代码质量指引](code-quality.md)。尚未注册/启用的候选不在覆盖检查内。

新增规则：明确失败模式 → 查找既有规则和能力 → 确定接收点/范围 → 真正解析或执行正反例 → 扫描存量 → 选择有依据的 warning/error → 文档与代码共同接线。例外就近记录技术理由；不得通过扩大忽略目录或增加债务额度掩盖新增违规。字段存在只证明文档结构完整，不能自动判断解释质量。

停用/移除：记录治理问题是否消失、原生工具是否替代、误报与运行成本、剩余风险承担者；先确认替代覆盖，再删除实现、配置、测试和无用 helper。保留有用决策来源。现有外部 `anti-slop` 行为与版本说明仍由 [UPSTREAM](../../tools/lint/anti-slop/UPSTREAM.md) 拥有，不修改 vendored 实现来迎合新规则。

## 诊断到修复

`node tools/lint/governance/diagnostics.mjs <oxlint|stylelint> [原生参数...]` 直接执行已有本地工具。根 lint 命令在这两处接入同一入口；直接调用原生工具仍保持原生行为。帮助为 `node tools/lint/governance/diagnostics.mjs --help`。

入口逐字节转发原生 stdout/stderr，在 stderr 追加实际报告规则的原因、修复和 `docs/engineering-governance/文件.md#规则标题`。文档路由直接读取上述规则段，含 override 启用项；没有第二份自定义规则到文档的手工映射。重点原生规则使用各自的项目规则段；其余 Oxlint/Stylelint 原生规则从实际诊断 ID 拼接官方规则 URL，并给出原配置入口与[本地通用原则](code-quality.md#代码质量与既有规则)。JSON 等原生机器输出的 stdout 不追加文案，退出码与终止信号保留；执行失败仍报告真实错误。规则不产生诊断时不显示说明。

| 使用场景 | 命令 | 结果 |
| --- | --- | --- |
| 检查一个维护文件 | `node tools/lint/governance/diagnostics.mjs oxlint path/to/file.ts` | 原生位置和诊断，stderr 给出项目修复入口 |
| 需要机器输出 | `node tools/lint/governance/diagnostics.mjs oxlint --format json path/to/file.ts` | stdout 保持原生 JSON，指引单独在 stderr |
| 检查消费样式 | `node tools/lint/governance/diagnostics.mjs stylelint path/to/style.scss` | 保留原生 severity 和位置，追加设计系统修复入口 |

本地 Oxlint 1.89.0 的 default/agent 输出探针表明，`meta.docs.url` 不会显示到终端；Stylelint string 报告也不展示插件 URL。因此不能只填 metadata 就宣称已接通。此入口仅补输出缺口，不自制诊断 formatter、不改 vendored anti-slop，也不捕获后丢弃原生错误。配置、文件选择、修复参数和工作目录仍由原生工具拥有，入口没有新的环境变量或持久配置。

完整 lint 的其他阶段也必须把失败带回其拥有者：

| 阶段 | 诊断中的设计/修复入口 | 先理解的原则 |
| --- | --- | --- |
| 翻译与生成契约 | [翻译审阅](../i18n/translation-review.md)、[i18n 治理](i18n.md) | 在使用语境核对语义、参数和各语言，再精确接受审阅；生成物不手改 |
| 工程文档链接 | [README 与导航](readme-authoring.md)、[项目结构](../development/structure.md) | 链接和正文必须对应当前真实职责，迁移后追踪拥有者 |
| 目录/README | [结构治理](structure.md)；每条报告另有 Principle、Suggested action、Guidance | 指标定位问题，不按阈值盲目拆目录或堆占位 README |
| Oxlint / Stylelint | 对应八字段规则段；原生规则附官方依据和[本地原则](code-quality.md) | 先理解契约、失败模式和例外，再修复具体实现 |
| 组件使用索引 | [组件索引工具](../../tools/design-system/components/README.md)、[组件结构](component-structure.md) | 原生声明、实际用法与目录元信息是来源，生成索引不是新的手工真相 |
| 规则说明契约 | 本页及各规则所属主题 | 文档存在只证明结构完整，仍须核对解释、范围和正反例 |

根命令与定向命令复用这些原入口；成功不输出修复指引。直接绕开包装运行原生 Oxlint/Stylelint 只有原生诊断，不能当作已经提供本仓库设计说明。自动文档检查防止启用的项目规则漏写原因、原理、覆盖、限制、修复、例外、验证和移除依据；它不能判断文档内容真实，也不能把存在链接当作已经阅读。

若新项目规则已产生诊断却尚无说明，包装会明确报告缺失的设计指引，并链接到下面的规则说明契约；先补理由和范围，不能把“当前没有指引”当作可以忽略告警或随意修改的理由。

## governance/rule-documentation

- 原因：新增规则容易缺少理由和能力边界，长期无法判断继续维护还是删除。
- 原理：从当前配置发现启用的自定义规则与三个重点原生规则，读取本目录 Markdown，要求每条有唯一说明和八个非空字段；解析失败、发现为空或缺文档都失败。同一解析结果提供 CLI 诊断路由。
- 覆盖：根 Oxlint/Stylelint 和 overrides 中启用的三个自定义 namespace、重点原生规则、结构检查器的实际规则对象，以及本检查自身；不导入重型 lint 插件。
- 限制：不证明文字准确、源实现正确或测试执行通过；未启用候选、独立试点和其余原生规则由其拥有者负责。
- 修复：在对应领域文档补规则标题及八个字段，保留实际来源和证据；不要用空白占位。
- 例外：原生规则引用官方解释，候选清楚标注未启用；活动自定义规则不能豁免说明。
- 验证：`tools/lint/governance/rule-documentation.test.ts` 验证发现、缺项、重复、空字段、代码块伪装和非空性；入口为 `pnpm run check:governance`。
- 移除：规则说明已由同等覆盖、自动发现且有拒绝样例的工具强制时才能替代。

## project/no-unused-module-exports

- 原因：意外公开的 helper 和废弃导出让模块边界失真并增加维护成本。
- 原理：沿用 TypeScript AST、模块 resolver 和导出使用图，从实际 import/re-export 传播使用关系；具名消费穿过多层星号 barrel 时沿边继续传播同一名称，保留 type/value 掩码和循环收敛。配置 entryFiles 将真实构建脚本纳入同一分析图，识别直接从 vite 导入的 createServer 及其顶层 await 返回实例上的静态 ssrLoadModule 运行时加载。已使用操作/类型的显式签名及原生 JSDoc link 继续传播到契约类型，并保留同一已使用入口中对应的纯类型 re-export。机制见[公开签名兼容说明](architecture.md#公开签名与既有-unused-export-检查的兼容)。
- 覆盖：配置指定源图中的值和类型、具名/链式/星号聚合、显式输入/结果及嵌套契约、普通泛型遮蔽、公开错误词汇；值 import/require/literal dynamic import 同时连接 Storybook 原生精确 alias/importer resolver 的实际替换目标，保留普通目标，具名消费不放大为整文件豁免。孤立导出、同一替换文件中的无消费者导出、无用外部 barrel、仅实现体需要的 type re-export、无用 wrapper 和运行时值仍拒绝。
- 限制：语法分析不推断返回/initializer 类型或全部复杂类型绑定；直接 import 仍视为使用，不做死代码可达性分析。Vite loader 仅识别具名 createServer（含导入 alias）、顶层 await 实例绑定和 literal 模块 ID；不跟踪任意封装、重新赋值、作用域遮蔽、非默认 Vite root 或计算路径。与动态 import 一样，原生模块加载标记目标值导出，不标记擦除的类型；这不是逐属性可达性证明。其他反射、外部 package 消费及框架约定仍可能需准确例外。
- 修复：删除无用导出或收回文件内；真实外部消费者使用准确例外。
- 例外：Next/Vinext 约定导出、stories、独立 SDK 入口、vendor primitives 按既有配置处理。entryFiles 不是豁免：该文件及其实际模块加载仍接受导出使用分析；当前根配置登记 `packages/tooling/src/codegen/generate-server-actions.mjs`，不忽略契约根或生成目录。
- 验证：[原生 CLI 测试](../../tools/lint/oxlint/no-unused-module-exports.test.ts) 的既有用例曾通过；合法集合另跑退出0。Notifications 相关25文件根配置聚焦 lint 无诊断，同次7文件265项回归通过，范围见[模块任务](../../.controller/engineering-governance/enforcement/tasks/module-enforcement.md)。全仓 `pnpm run lint` 与复杂外部入口的消费者构建/测试仍须由集成方执行，不以本次局部通过代替。CLI fixtures 覆盖 tsconfig 外 .mjs/Vite root-relative loader、同名 decoy/未 await/计算 ID，以及本轮新增 CommonJS destructuring+namespace require、dynamic import value-vs-type、unresolved import-type 的 nested child visit。因 2026-11-03 主控按用户 source-first 要求撤销治理回归排期，这些新增 fixtures 的最终运行延期；由未来集成方执行后补证据。
- 移除：其他模块导出工具验证保持当前框架/类型/外部消费覆盖后替代。

实现职责：`no-unused-module-exports.js` 拥有选项、缓存、TypeScript program 生命周期及 Oxlint 报告；同名前缀的 `-ast.js` 解析模块与使用语法，`-model.js` 传播值/类型导出使用，`-signatures.js` 连接显式公开签名。依赖由规则入口编排，私有 helper 不反向依赖入口；AST 递归只维护一份 namespace/Vite 状态。原生报告消息、位置和 `noUnusedModuleExportsRule` 导出保持稳定，验收状态记录在所属任务，不以预算达标代替行为验证。

Storybook 替换关系的唯一来源是 [`tools/storybook/aliases.ts`](../../tools/storybook/aliases.ts) 的 `storybookAliases` / `resolveStorybookEffect`；规则直接复用这个只依赖 Node 与擦除类型的纯宿主模块，不执行 main/Vite config，不自建配置 evaluator。当前正则 alias 与 importer 限制照原生函数执行，替换文件须已在分析输入中；type-only 输入不使运行时值导出变为已使用。此关系与普通 import 一样不证明宿主可达性，不扩展为其他宿主、计算路径或 re-export 替换的解释器。原生 CLI 回归只选择实际替换模块与小型 fixture program，保留 namespace/require/dynamic、普通生产消费者、type-only、同文件未使用导出和完全孤立 preview 的正反例。

## project/no-object-params-in-react-cache

- 原因：React cache 按对象引用区分参数，反复创建对象会使预期去重失效。
- 原理：跟踪 React cache 导入及直接回调，识别对象解构、对象默认值和现有参数类型/命名模式。
- 覆盖：当前 AST 可识别的直接 React cache 回调。
- 限制：未追踪间接函数或完整类型/引用稳定性；局部启发式不能证明缓存命中。
- 修复：按约定使用原始值参数或已有稳定 key，不序列化任意复杂对象。
- 例外：真正稳定对象需依据实际调用语义评估，不能扩大路径忽略。
- 验证：`pnpm run lint`；关键路径另以真实同请求调用验证。
- 移除：缓存机制变化或更精确类型规则覆盖参数稳定性时评估替代。

## project/no-next-link-in-translatable-pages

- 原因：本地化页面直接使用 next/link 会使跳转脱离当前 locale。
- 原理：按源文件路径和 import declaration 检查 next/link，提示使用 i18n/navigation。
- 覆盖：当前实现识别的 app/[locale] 路径中的直接导入，包含 localized admin；旧 admin 豁免已经移除。
- 限制：不追踪封装、re-export 或动态导入，也不判断每个 href 的目标语义。
- 修复：使用 `@xsaas/saas-vinext/i18n/navigation.ts` 的 Link；先核对目标是否明确非本地化机器路径。
- 例外：本地化路由外保持原边界；目标是否为机器端点仍按真实语义处理，没有 admin 目录豁免。
- 验证：`tools/lint/oxlint/no-next-link-in-translatable-pages.test.ts` 的 17 项真实 CLI 测试通过；localized admin 323 文件和整个 locale 树 503 文件扫描均无违规。
- 移除：所有入口都被等价或更全面的 locale 导航约束覆盖后替代。

## project/client-translations-under-client-namespace

- 原因：根 provider 只转发 Client 消息，客户端读取其他 namespace 会缺失。
- 原理：识别 use client 和客户端 seam 的 useTranslations 导入，要求静态 Client namespace。
- 覆盖：直接客户端入口中的该 hook，包括 import alias；无 namespace 和动态 namespace 会报告。
- 限制：不建立完整传递客户端依赖图，不检查任意第三方 translator 数据流。
- 修复：使用明确 Client namespace 并更新 catalogs，或保留服务端翻译。
- 例外：服务端可读取其他 namespace；用户内容不是翻译键。
- 验证：`pnpm run lint`、`packages/i18n/src/client-namespaces.test.tsx` 和 provider tests。
- 移除：客户端消息投影变化且由新类型/运行时约束覆盖后替代。

## project/require-form-method-post

- 原因：hydrate 前默认 GET 提交会把敏感表单字段放进 URL。
- 原理：检查原生 form 的 method/action 属性与 spread 顺序，要求安全提交语义。
- 覆盖：显式原生 form，直接函数 action 和 dialog 按实现处理。
- 限制：不证明 CSRF、服务端校验、身份或权限正确，不追踪组件转发的全部行为。
- 修复：普通表单显式声明 method=post，按 action 实际语义连接提交。
- 例外：dialog 不发送网络请求；直接函数 action 按现有框架规则接受。
- 验证：`tools/lint/oxlint/require-form-method-post.test.ts`；hydration 行为保留浏览器场景。
- 移除：框架或替代规则保证 hydrate 前后字段不进入 URL 后替代。

## project/no-inline-styles

- 原因：消费处固定视觉值绕过设计 token 和主题能力。
- 原理：检查显式 JSX style 类属性和 style 元素；既有债务按源码和数量扣减。
- 覆盖：src 中规则声明的属性和元素；细节见 [原说明](../../tools/lint/oxlint/design-system/README.md)。
- 限制：不追踪 spread、DOM mutation、第三方生成样式或全部 Tailwind 任意值。
- 修复：使用语义 class 和既有 token；真正运行时数据放入小型适配器。
- 例外：Satori OG 有技术例外，旧债务不能扩额。
- 验证：`tools/lint/oxlint/design-system/no-inline-styles.test.ts` 与 `pnpm run lint`。
- 移除：等效设计系统约束替代或消费机制变化时评估。

## project/require-semantic-assets

- 原因：消费处直引图标、固定图片和 SVG 绕过可主题化素材入口。
- 原理：检查导入和显式媒体属性，区分资源定义与消费。
- 覆盖：可识别图标包、静态资源、Logo 和 SVG。
- 限制：warning 不阻断，也不证明主题映射完整；动态媒体由业务负责。
- 修复：使用设计系统语义素材入口，复用既有声明。
- 例外：资源拥有者、类型导入、用户动态内容和 vendor 边界按原策略处理。
- 验证：`tools/lint/oxlint/design-system/require-semantic-assets.test.ts` 包含真实 TSX/Oxlint 探针。
- 移除：资源组件或编译工具提供同等覆盖时替代。

## project/require-component-stories

- 原因：组件缺少可发现关联场景，扩展者难以理解用途和状态；设计原则见[组件场景设计](component-stories.md)。
- 原理：发现导出 UI 组件，在同一组件拥有者内寻找真实运行时 import；每次 lint 进程内共用一份关联索引，组合 story 可同时关联不同子目录的基础组件，不要求每个文件单独建 story。
- 覆盖：根 overrides 指定的公共组件、设计系统组件及页面私有 `_components`（包含业务区块）；页面、路由入口与 `_layouts` 不强制 Storybook，其运行语义由对应集成/E2E 验证。
- 限制：关联不证明场景完整、play 成功或视觉正确；当前 warning。
- 修复：先读 docs/engineering-governance/component-stories.md，确认真实使用和状态，再复用或补充组件拥有者内的场景；不要添加空 story 或只有 import 的占位物。
- 例外：支持文件、非组件导出、HTML document 壳与只透传 children 的 Provider 不要求 story；Provider 内有实际 UI 仍检查。显式 server-only、实际 await、没有嵌套函数、循环或事件属性且所有返回只委托给无 children 的已导入组件（或仅含这些组件的平铺 fragment）的服务装配也不强制预览，其数据/失败由所属测试验证、被委托 UI 仍要真实场景；async/server-only 本身不豁免独立 HTML、嵌套组合、循环或内嵌 JSX。无参数同步函数仅返回 React 具名导入的 Suspense、fallback 字面量 null 和一个仅带 JSX 字符串或布尔简写属性的已导入无 children 组件时，也不要求边界另建 story。可见/未知 fallback、动态属性、额外逻辑、交互和真实组合仍检查。例外不证明运行正确、子组件覆盖或序列化安全，不用空 story 充数。
- 验证：`tools/lint/oxlint/require-component-stories.test.ts`；浏览器执行由 Storybook runner 负责。
- 移除：替代发现机制保持组件可发现性及执行边界时评估。

## design-system/no-magic-values

- 原因：CSS 固定视觉值绕过主题和 token，统一调整困难。
- 原理：Stylelint/value parser 检查声明与条件中的数值、颜色和 var fallback。
- 覆盖：CSS/SCSS；tokens/themes 等严格，其他存量按当前 warning。
- 限制：不能判断 token 命名和布局合理性，不自动把数字转换成 token。
- 修复：复用语义 token，真正结构值按既有定义处理。
- 例外：零、完整视口、fr 等结构语义及 vendor/token 声明按原文档处理。同一声明块内明确 position:absolute、left/top:50% 与对应单一 translateX/Y(-50%) 或 translate(-50%,-50%) 的配对居中是几何关系；不放开独立宽度/偏移百分比、像素位移、额外变换或跨规则推断。
- 验证：`pnpm run lint:styles`，细节见 [原说明](../../tools/lint/oxlint/design-system/README.md)。
- 移除：标准规则具备 calc/fallback 和结构例外的等效覆盖时替代。

## design-system/require-semantic-assets

- 原因：CSS 裸资源 URL 绕过主题资源映射。
- 原理：现有 Stylelint 插件检查 url 使用及语义资源定义位置。
- 覆盖：CSS/SCSS 中可静态识别的资源 URL。
- 限制：不覆盖 JSX 动态媒体，也不证明资源存在；当前 warning。
- 修复：拥有者定义 asset 映射，消费处使用变量。
- 例外：字体源、SVG 本地片段和资源定义按原素材策略处理。
- 验证：`pnpm run lint:styles`，实际边界见原设计系统文档。
- 移除：资源编译机制提供同等覆盖和可诊断映射时替代。
