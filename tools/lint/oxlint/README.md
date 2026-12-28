# 项目 Oxlint 插件

根 `.oxlintrc.json` 加载 `index.js` 的 `project` 规则注册表，为仓库约定提供局部 AST/引用检查；实际启用范围由配置拥有。

| 路径/文件族 | 职责 |
| --- | --- |
| [index.js](index.js) | 聚合规则对象并导出插件 |
| [architecture/](architecture/README.md) | core/应用、契约、浏览器与模块公开边界 |
| [database/](database/README.md) | D1 写入能力约束 |
| [i18n/](i18n/README.md) | 可见字面量文案检查 |
| [design-system/](design-system/README.md) | inline styles 与语义资产使用规则 |
| [no-unused-module-exports.js](no-unused-module-exports.js) 与对应测试 | 项目引用图上的无消费者导出，识别 Vite glob、原生 Storybook 替换后的值消费与普通模块/签名关系 |
| `no-unused-module-exports-{ast,model,signatures,projects}.js` | 上述规则私有实现：语法与引用抽取、使用传播、公开签名类型、compiler/namespace 输入；相邻测试覆盖真实 CLI |
| [no-object-params-in-react-cache.js](no-object-params-in-react-cache.js) | React cache 回调参数稳定性约束 |
| [no-next-link-in-translatable-pages.js](no-next-link-in-translatable-pages.js)、[client-translations-under-client-namespace.js](client-translations-under-client-namespace.js) | locale 导航和客户端 namespace；导航规则附测试 |
| [require-component-stories.js](require-component-stories.js)、[require-form-method-post.js](require-form-method-post.js) 与对应测试 | 组件 story 关联和表单 method |

规则原因、覆盖和例外见[治理入口](../../../docs/engineering-governance/README.md)与[规则编写约定](../../../docs/engineering-governance/rules.md)；第三方 anti-slop 插件在相邻 [`anti-slop/`](../anti-slop/) 独立维护。

导出图使用原生 tsconfig `fileNames`。指定单个项目时只分析该项目；solution 逐图保留原生 alias，再合并真实引用信用。根规则的 `programContexts` 指向既有 `.fallowrc.jsonc`，读取其 `resolve.programContexts`，不复制角色表。注解须精确覆盖 root references，应用 namespace 不重叠且配置位于其中；repository 不占 namespace。缺项、额外角色与 symlink 别名拒绝，无注解的旧项目保留原合同。配置与注解变化使进程内分析缓存失效。

应用 compiler 显式包含的共享输入沿用原有各应用独立引用分析；仅在 repository compiler 中的源只提供共同候选目标，须由本图自身输入或实际引用闭包成为 caller。各图另保留兼容的精确 `entryFiles`。这不是 Fallow 运行 liveness：共享测试等编译引用不必先证明运行可达。第二应用真实引用的共享导出保留，同文件 unused sibling 仍报告；中性程序不能向 ambient 或另一图借 app alias。Node `.mjs` 同样按真实 compiler 成员或显式入口纳入。TypeScript 通配 include 不遍历点目录，真实 `.well-known` 机器路由由应用 tsconfig 显式纳入，不另登记路由表或豁免服务导出。

Drizzle 默认配置中真正从 `drizzle-kit` 导入的 `defineConfig`，其 literal schema 路径/数组为精确值 namespace 消费：只匹配该配置目录下的指定文件，保留负 glob；计算输入、spread/计算 override 不推定。原生 loader 枚举 schema 的 `Object.values`，故读取其全部值导出；类型、未转发 leaf 导出和同级私有文件继续检查。插件 loader 的 default 消费不等于消费插件的具名重导出，CLI 在同文件调用函数也不等于外部消费者。

导出图复用 [Storybook aliases](../../storybook/aliases.ts) 的纯 `createStorybookAliases`，不执行 main/Vite config，不读取 ambient 应用或解析任意配置表达式。各 program 用自己的原生 compiler resolver 按真实 importer 解析规则里的 workspace 源，缓存沿用同一 native resolution；缺应用投影不借另一图或环境补齐。普通 TypeScript 消费目标保留；值 import、具名/namespace require 与 literal dynamic import 另连接精确 alias 或 importer 约束后的替换目标，且目标必须已在同一分析图内。具名消费只标记对应导出；未消费的同文件导出、普通生产目标和 type-only 输入仍检查。没有 preview/mock 目录豁免；该关系不证明某个源码一定在 Storybook 可达图中。re-export、计算路径与其他宿主的替换仍只按既有静态关系分析。

具名使用可沿多层 `export *` 保持同一导出名继续传播，每条边保留原有 type/value 掩码；循环由既有使用状态收敛。仅有中间 barrel 不会终止真实类型消费者，其他同文件或同一星号分支上的未消费导出仍报告。对应原生 CLI fixtures 覆盖多层类型/值、type-only 星号边、循环与未使用的对照导出，不登记“公开即存活”的例外。
