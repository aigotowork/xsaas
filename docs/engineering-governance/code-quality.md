---
schema: document
description: 原生规则、反低质量规则和设计系统治理职责
---

# 代码质量与既有规则

> [文档地图](../README.md) · [领域入口](README.md)

保留 `.oxlintrc.json` 当前 TypeScript、React、Next、promise、Vitest、a11y 和 import 配置，不批量启用全部推荐规则。原生行为查阅 [Oxlint rule reference](https://oxc.rs/docs/guide/usage/linter/rules.html)，项目适用范围与例外以配置为准。外部规则的来源及本地取舍见 [anti-slop UPSTREAM](../../tools/lint/anti-slop/UPSTREAM.md)。

CLI 报告通过[诊断到修复](rules.md#诊断到修复)定位本页的原则、修复与原生依据。`eslint/` 是 Oxlint 对未带 namespace 的 ESLint 原生规则使用的诊断名称；配置仍使用原有短名。复杂度、文件长度和花括号的本地要求见下面三个规则段，原生语法和计算细节分别链接官方说明。

| 治理对象 | 当前规则例子 | 能力边界 |
| --- | --- | --- |
| 异步错误 | no-floating-promises、await-thenable | void 标记不证明副作用已正确处理失败 |
| 类型逃逸 | no-explicit-any、no-unnecessary-type-assertion | 外部输入仍需运行时校验 |
| 分支完整性 | switch-exhaustiveness-check | 不证明领域模型完整 |
| React 正确性 | rules-of-hooks、jsx-key | 状态、effect 和 RSC 仍需场景设计 |
| 浏览器安全 | jsx-no-script-url、iframe-missing-sandbox | 不证明所有注入或授权风险不存在 |
| 可访问性 | alt-text、aria/role 系列 | 键盘、焦点与朗读需要浏览器验证 |
| 测试卫生 | no-focused-tests、no-disabled-tests | 不证明断言有独立 oracle |
| 死代码与重复 | no-unused-module-exports、fallow audit | 不能为清零删除真实框架/外部入口 |
| 设计系统 | 项目 Oxlint、Stylelint | token/素材拥有者保留原始语义 |

未来 Gitleaks、Semgrep 仅在有明确缺口、版本/许可和实际误报验证后接入。目录数量、复杂度和重复度用于定位，不作为业务正确性分数。以下规则说明不改写 vendored 行为；升级按 UPSTREAM.md 并保持 oxlint 与插件版本一致。

多应用 Fallow 的程序选择、共享消费并集、历史归属、Complete 和 ESM 导出歧义适用模型见[应用程序与仓库静态分析](application-program-analysis.md)。原生发现必须先表达真实消费者，才能据 unused finding 修改产品。

## eslint/complexity

- 原因：分支过多使同一函数的决策、失败和状态关系难以验证；数量用于定位需要理解的职责。
- 原理：[Oxlint complexity](https://oxc.rs/docs/guide/usage/linter/rules/eslint/complexity.html) 按原生 AST 计算圈复杂度；根配置上限为 30，超过才报 error。
- 覆盖：根配置实际选中的非 type-aware JS/TS 函数，包括维护中的 `tools/**`；第三方 anti-slop、执行记录和生成区域按配置精确排除。
- 限制：不等于 Fallow 的低阈值 health 候选，不证明业务职责错误；生成代码和工具盲区需明确区分。
- 修复：先核对函数承担的决策和真实调用者，再抽取有独立职责的选择器或处理阶段，保留错误、权限和资源生命周期；不要为了降低数字改成表驱动或搬分支。
- 例外：必须基于算法、协议或生成器边界说明；不得提高上限或扩大忽略来消除真实复杂实现。
- 验证：原生 `oxlint` 使用仅含 `complexity: ["error", {"max": 30}]` 的临时配置、单线程且无类型服务；记录实际文件集合和每个函数的位置/复杂度，不能把空文件集当通过。
- 移除：有同等函数覆盖、明确计算口径和实际拒绝样例的原生替代后评估。

## eslint/max-lines

- 原因：大文件可能混合多种修改原因，增加导航和局部验证成本。
- 原理：本仓已关闭原生 [Oxlint max-lines](https://oxc.rs/docs/guide/usage/linter/rules/eslint/max-lines.html)，由结构治理统一检查 600 个非空行或 30,000 个 Unicode 码点的 OR 预算，避免重复诊断并覆盖字符密度。
- 覆盖：结构检查器维护范围内的 TS/JS/CSS/SCSS；生成文件、声明文件和第三方按结构治理规则排除。
- 限制：行数不证明职责混杂，拆出无独立职责的小文件或删必要注释不能改善结构；原生规则不检查字符预算。
- 修复：按[模块设计](module-design.md)确认职责与依赖，分离共同变化的能力并更新真实消费者；清晰单职责的大文件保留具体依据。
- 例外：生成器拥有的文件改生成源；其他例外根据内容和调用关系判断，不机械套用阈值。
- 验证：`pnpm run check:structure` 保留文件位置和 warning；重构另跑所属消费者测试。原生 Oxlint 不再重复报告 max-lines。
- 移除：结构治理提供等效源码位置、范围和可执行拒绝覆盖后评估去重，不仅因为报告重复而移除。

## eslint/curly

- 原因：无花括号的控制流容易在后续增加语句时改变条件语义。
- 原理：[Oxlint curly](https://oxc.rs/docs/guide/usage/linter/rules/eslint/curly.html) 以 `all` 模式要求控制语句使用花括号。
- 覆盖：根配置实际选择的 JS/TS 控制语句。
- 限制：原生 autofix 可能产生 `if (x) {return;}`；修复成功不代表符合项目逐行展开的代码约定。
- 修复：添加花括号，并把语句体放在独立行；确认原有条件和执行次序不变。
- 例外：不为个人格式偏好关闭；工具输出不等于维护代码例外。
- 验证：聚焦原生 lint 确认拒绝无括号分支，审阅 autofix 后的行结构并运行受影响行为检查。
- 移除：等效解析/格式检查同时保证花括号与行为兼容后替代。

## anti-slop/no-reduce-accumulator-copy

- 原因：reduce 反复复制增长中的累积结果可能产生二次工作量。
- 原理：上游 AST 识别累积器复制模式，与原生 no-accumulating-spread 配合。
- 覆盖：固定版本定义的 reduce/复制写法。
- 限制：不证明任意集合操作的复杂度，不替代真实规模测试。
- 修复：使用局部累积或现有直接集合操作，保持语义。
- 例外：技术例外需准确说明规模和语义，不能只为表达偏好放宽。
- 验证：`pnpm run lint`；升级遵循 UPSTREAM.md。
- 移除：原生规则完整覆盖并用拒绝样例证明后替代。

## anti-slop/no-chained-type-assertions

- 原因：连续断言可能把不兼容值伪装成合法类型。
- 原理：上游检查连续类型断言语法。
- 覆盖：固定上游可识别的断言链。
- 限制：不验证运行时值或单个断言正确性。
- 修复：修正真实类型、验证输入或调整构造，不能换一种 cast 绕过。
- 例外：测试 partial SDK/binding doubles 按根 overrides 放行，生产不沿用。
- 验证：`pnpm run lint`；类型检查独立运行。
- 移除：原生规则保持覆盖和测试例外后替代。

## anti-slop/no-object-parameters

- 原因：宽泛 object 参数没有表达调用方可以传入的字段。
- 原理：检查 object 参数类型及受支持别名；不是禁止具名参数对象。
- 覆盖：固定上游定义的参数类型位置。
- 限制：不判断接口领域语义，也不要求每个函数新建 interface。
- 修复：使用拥有者提供的实际类型，外部输入先在边界解析。
- 例外：动态边界仍需明确输入语义，不能换别名绕过。
- 验证：`pnpm run lint`；实际语法以 vendored 源为准。
- 移除：等效类型/原生约束提供相同意图后替代。

## anti-slop/no-reflect-apply

- 原因：无必要的反射调用隐藏参数关系和类型约束。
- 原理：上游识别 Reflect.apply。
- 覆盖：固定版本识别的反射调用。
- 限制：不是通用反射或恶意代码检测，不证明全部间接调用。
- 修复：使用普通类型化调用；真实协议适配说明边界。
- 例外：必要协议例外单点说明，不能使用别名或 cast 绕过。
- 验证：`pnpm run lint`；升级复核差异。
- 移除：更精确原生约束替代或调用机制变化后评估。

## anti-slop/no-reflect-get

- 原因：无必要反射读取隐藏对象字段契约。
- 原理：上游识别 Reflect.get。
- 覆盖：当前版本定义的访问语法。
- 限制：不禁止全部动态索引；外部数据仍需验证。
- 修复：使用类型化属性访问或验证后的索引。
- 例外：运行时协议适配需单点原因，不扩大目录豁免。
- 验证：`pnpm run lint` 与相关边界测试。
- 移除：原生等效覆盖或协议机制变化后替代。

## anti-slop/no-unknown-type-aliases

- 原因：为 unknown 换名可能伪装领域约束。
- 原理：上游检查 unknown 别名和支持的解析模式。
- 覆盖：固定版本定义的 alias 结构。
- 限制：不否认输入需要 unknown，不禁止合法 narrowing。
- 修复：定义真实结构，或让输入显式 unknown 并验证。
- 例外：不借本规则强推未启用的 no-unknown-parameters/returns。
- 验证：`pnpm run lint`，取舍见 UPSTREAM.md。
- 移除：类型系统或原生工具表达同等意图后替代。

## anti-slop/no-widen-then-assert

- 原因：先放宽类型再断言回去可能掩盖错误构造。
- 原理：检查固定版本支持的 widening 与断言组合。
- 覆盖：当前上游定义的模式。
- 限制：不是完整数据流证明，不保证单个断言正确。
- 修复：直接构造满足契约的值，或做真实边界验证。
- 例外：不得改写等价 cast 规避；外部 API 类型错误需明确原因。
- 验证：`pnpm run lint` 与 `pnpm run typecheck`。
- 移除：原生能力替代后清理本地绑定及无用 helper。
