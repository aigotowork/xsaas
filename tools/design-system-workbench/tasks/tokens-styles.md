---
schema: task
status: completed
agent: uitest-zaloga
description: Complete token/theme and public recipe integration
---

# Tokens、风格与公共类

用户授权由 vofuro 统一整合；先读 coverage.md。你负责 prototype/modules/foundations、prototype/modules/recipes，以及必要 Vite 基础来源定义；不再修改 shell/main/聚合验证入口，避免与主控并行冲突。

1. 把现有 catalog.ts 迁入 foundations 并扩展读取 canonical foundations.tokens.css、semantic.tokens.css、default/ocean 与 Tailwind 字体；覆盖所有公共运行时 token，保留别名/派生关系、来源和元数据。明确区分构建期 Sass 断点与运行时 CSS 变量，不能让调色器声称修改了媒体阈值。不要无限扩展正则解析任意 CSS，已有 CSS 工具优先。
2. 提供 default/ocean × light/dark 的基础值、编辑验证、草稿保存/导入/CSS 导出。草稿按风格与明暗隔离，当前版本可直接设计正确 schema；不需要内部实验协议兼容层。未知项、非法值、引用循环与无效长度等需阻止。主控消费你提出的有限 API；尽早在本 task 写下并告知接口，内部实现继续。
3. 导出 FoundationsModule、RecipesModule，接受 ../../module-contract 的 WorkbenchModuleProps。公共类覆盖 styles/README 的全部公开类/变体、显式 admin 和 vendor 入口；真实导入/实际样本，含网格参数、内容宽度/compact、滚动衰减与状态。不是添加一堆无需求的新生产 class。
4. 与现有 assets 浏览器保持兼容：资产支持来自 canonical source 的风格/模式解析，缺失仍明确。不要复制或修改生产主题/素材值。Shell 全局 style/mode 由 vofuro 控制。

可 export recipeCoverage 与主题/token 元数据供导航和验收。你可自行启动临时独立入口做针对性验证，不跑整仓命令，不操作共享5184服务。只有接口、实质阻塞和最终结果需要发消息。最终更新本 Task 和相关现有 owner 记录。

## 接口（zaloga）

- `modules/foundations/index.ts` 导出 `FoundationsModule`，`catalog.ts` 是独立 API 入口；`modules/recipes/index.ts` 导出 `RecipesModule`、`recipeCoverage`。
- `catalog.ts`：`styles = ["default", "ocean"]`、`modes`、`Style/Mode/Token/Overrides`（Draft 返回类型由 makeDraft/parseDraft 推断）；`tokens` 含 `values[style][mode]`、`source`、`references`、`layer`、`derived` 与既有 kind/group/description/usage/editable；`groups/sourcePath/derivedCount` 保留。
- `baseValues({ style, mode })` 返回包含别名的 CSS 变量表；`emptyOverrides()` 返回 `Record<Style, Record<Mode, Record<string,string>>>`。
- `validateValue({ token, value, style, mode, overrides })` 返回错误字符串（成功为空）；检查完整引用图和派生长度，调用方传入当前草稿以验证组合约束。
- `makeDraft({ name, overrides })`、`parseDraft(text)`、`draftCss(overrides)` 保留名称；schemaVersion=2，包含两套风格及双模式，导入为原子验证；无旧实验协议兼容。
- `buildTimeTokens` 只读展示 Sass 断点，不进入 `tokens` / 草稿。
- 两个模块均接受既有 `WorkbenchModuleProps`（mode/values/onSelectToken）；global style/mode 与草稿状态仍归 shell。模块不自建主题 Provider。
- `foundations/source.mts` 用已有 `postcss-scss` 读取已知 CSS 规则；Vite define 注入元数据与全部基础来源指纹。不会把 CSS parser 装进浏览器包。

## 实现与定向验证

目录职责：`foundations/source.mts` 在构建时使用现有 PostCSS SCSS AST 读取有限 canonical 来源，`catalog.ts` 负责浏览器草稿边界，`foundations.tsx` 负责静态状态平铺；`recipes/` 直接导入公共 CSS/SCSS 并组装真实样本。没有新增生产 class、主题值或依赖。

当前目录 99 个运行时变量，保留 default/ocean × light/dark、来源与引用关系；四个上下文的公开键集合不一致会令构建失败。编辑只支持受管 var 引用，不接受未知引用或 fallback 分支；全图验证防止间接循环，派生圆角必须有效。Sass compact 断点只读，不进入覆盖表。未识别的新 token 作为待补元数据的只读条目，不推断为已支持的编辑类型。

公共类覆盖基础入口、text-balance、bg-grid、AdminPage 三变体/标题/compact、console 三个公开选择器、15 个 scroll-fade 实际组合。数字倍率类与相应基础类一起消费，单独倍率类并不产生遮罩。后台样本使用真实 Ant Design App/Drawer；局部 Provider 只展示上游算法的 light/dark，不宣称 CSS 风格已重新映射 Ant Design 颜色。

定向浏览器入口位于 `modules/foundations/verification/`：先运行 `node .../server.mjs`（独立 5197），再运行 `node .../verify.mjs`。7 组场景涵盖数据发现、选择联动、四上下文 JSON/CSS 往返、14 类值拒绝与严格 schema/原子导入、公共类参数传播、真实抽屉、滚动起终点/RTL、窄屏与实际 compact 边界。报告写入仓库 `tmp/design-system-foundations/report.json`。无 screenshot / AI 读图。

共享 shell、总览、资产、聚合 runner、离线构建与全仓验收由 coverage.md 的 vofuro 接续；本 Task 不操作共享 5184。

## 交付结果

2026-11-02：本任务完成，交付给 coverage.md 的聚合 owner。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 独立 workbench 类型检查 | exit 0 | [typecheck](../verification/foundations/typecheck.txt) |
| 模块定向 Oxlint + type-aware | exit 0；临时配置加载实际项目规则并取消 tools 排除，没有规则 suppression | [oxlint](../verification/foundations/oxlint.txt) |
| 新增 foundations/recipes SCSS | exit 0，0 warning / error | [stylelint](../verification/foundations/stylelint.txt) |
| 独立浏览器 | 7 组通过；99 个 token 与磁盘 CSS 变量集合一致，15 个衰减变体，0 pageerror | [报告](../verification/foundations/browser-report.json)、[输出](../verification/foundations/browser.txt) |

模块导出：`FoundationsModule` / `RecipesModule` 从各自 index.ts 消费；主题/草稿函数直接从 `foundations/catalog.ts` 消费，避免无消费者的重复 barrel。真实样本加有 data-design-source / data-recipe 便于聚合从源码独立验收。只读 Sass 元数据也有来源标识。

已释放临时 Oxlint 配置，独立 5197 验证进程已停止；没有修改 shell/main/聚合 runner 或共享 5184。全仓检查、离线 artifact 和五模块聚合验收由 vofuro 的 coverage.md 接续，不以本轮定向通过代替。

### 默认启动复核

聚合启动曾出现 504 Outdated Optimize Dep，原因是多个 Vite 预览共用优化缓存，不是 canonical 值校验失败。复核 `makeDraft(emptyOverrides)` / `draftCss(emptyOverrides)` 成功（schema 2、4 个 CSS 块），default/ocean × light/dark 全部返回空校验错误，未知只读项仍在 editable guard 前解析引用。没有修改 catalog 校验语义。独立 verification/server.mjs 现在使用单独的 `node_modules/.vite/design-system-foundations` 缓存，不覆盖主工作台优化产物。

独立缓存复核 exit 0，4 默认上下文全部通过，0 pageerror、0 HTTP 错误；[复核证据](../verification/foundations/default-contexts.json)。5197 已再次停止。
