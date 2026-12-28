# 工作台验证

当前交付路径为所选应用的 `.build/design-system-workbench/design-system.html`，由统一 application context 解析。以下执行结果均为此前目录结构下的历史证据，不代表当前目录结构的验证结果。

## 统一交付目录（2026-11-03）

目标：交付文件迁到 `dist/design-system-workbench/design-system.html`，保留独立预览；构建只清理自身输出，编译失败保留上一份 HTML。默认浏览器验证使用仓库外的单文件拷贝。统一构建、Storybook 输出和 CI 文档产物见[根 README](../../../README.md#构建与交付)。

已接入构建、预览、离线验证的 pnpm 命令与 CI；移除工具目录中提交的旧 HTML，交付文件由构建生成。第三方依赖许可从 Vite 构建结果内嵌到 HTML 注释，保持单文件分发。

| 检查 | 实际结果 |
| --- | --- |
| `pnpm run build:release` | exit 0；Web、公共/管理 SDK 与 CLI、工作台和 Storybook 均生成到根目录 `dist/` |
| 目录隔离 | 根目录无关产物保留；工作台旧文件清除；工作台目录仅有 `design-system.html` |
| 最终离线构建与浏览器 | exit 0；含依赖许可的 HTML 约 2.72 MB；仓库外 `file://` 拷贝通过 13 组场景、56 个可访问性状态，零 violation / pageerror / HTTP(S) 请求 |
| 编译失败恢复 | 隔离副本中令 Vite 编译失败；旧 HTML、同级其他产物完整保留，构建暂存目录清除 |
| SDK/CLI 消费者 | 13/13 通过；两个 CLI 可直接执行并输出版本 |
| Vinext 与类型 | `pnpm run check:vinext`、`pnpm run typecheck` 均 exit 0 |
| 定向 lint | 本次修改的构建、路径、浏览器工具和 Vite 配置通过；使用根规则、显式取消 `tools/**` 排除，并启用类型检查 |
| 全仓 lint | exit 1；其他文件的未使用导出、类型断言、Promise executor 返回值等错误 |
| 全仓单测 | 583 文件通过、10 文件失败；7293 项通过、16 项失败、24 项跳过；失败位于未由本任务修改的 Worker、OpenAPI、gateway、i18n、setup、promotion 等模块 |
| Fallow | 最终审计 exit 1；全仓 566 dead-code、648 complexity、100 clone groups、117 diff-risk，覆盖当时 5355 个变更文件；工作台包含既有复杂度和动态入口发现限制，不能宣称全仓审计通过 |

证据：仓库 `tmp/central-release-checks/` 下的 `build-release.log`、`workbench-build-final.log`、`workbench-browser-final.log`、`workbench-failure.log`、`test-clients-workbench.log`、`check-vinext-workbench.log`、`workbench-scoped-lint-final.log`、`lint-workbench.log`、`typecheck-workbench.log`、`test-unit-workbench.log`、`fallow-workbench-final.log`。离线详细报告位于 `tmp/design-system-workbench/offline-report.json`。自动可访问性报告保留 incomplete，不代表人工无障碍认证；此轮未运行真实部署。

## 当前：视觉与交互重构

所属：[体验重构任务](../tasks/visual-workbench.md)；基础样本的独立验证见[视觉表达任务](../tasks/visual-foundations.md)。以下为2026-11-02重构结果，后面的完整接入结果保留为历史记录。

- Tab是唯一模块导航；总览只在总览Tab挂载。1440px视口的画布主区为1120px，完整变量索引收进右侧检查器。
- 新增真实padding/gap、长度与缩放刻度、圆角、字体和动效操作回归；px/rem仅转换显示，修改才覆盖引用。移动端选样本后展开同一编辑器。
- 可访问性扩大到56个状态：四风格/明暗上下文 ×（七基础用途 + 基础组件 + 公共类 + 四编辑器子视图 + 资产）。继续保留incomplete，不把自动扫描等同完整无障碍认证。

| 检查 | 结果 |
| --- | --- |
| 聚合构建 | exit0；229.78kB CSS、2670.44kB JS（gzip 836.20kB），保留包体积提示 |
| 在线浏览器 | exit0；13组场景、56个状态，0 violation / pageerror |
| 离线file://浏览器 | exit0；同样13组场景、56个状态，0 violation / pageerror / HTTP(S)请求 |
| 来源与交互 | 32/32基础组件、88个编辑器非index TS/TSX来源、40 SVG、99 tokens、157资产绑定；真实公共类变体、Drawer和滚动行为保留 |
| 几何 | 390/1024/1440px无文档或弹窗横向溢出；600/900/1200px高窗口目录可独立滚动到最后一项，文档高度不超视口 |
| 类型与局部lint | 独立原型、全仓typecheck均exit0；原型/工具定向Oxlint exit0 |
| 样式 | 全部原型SCSS及修正的Ocean主题Stylelint exit0，0 warning；旧shell的212条warning已清除 |
| 全仓lint | exit1；该次运行在其他任务的API key文件发现2个error，见下文 |
| 全仓单测 | 501文件通过、3文件各一项5秒超时；这3文件单worker重跑10/10通过，没有提高超时阈值 |
| Fallow | 已完成，exit1；92 dead-code、524 complexity、97 clone groups、151 diff-risk，3670个变更文件 |

证据位于仓库tmp/design-system-workbench/：live-report.json、offline-report.json；visual-build.log、visual-live.log、visual-offline.log、visual-types.log、visual-root-types.log、visual-lint.log、visual-runner-lint.log、visual-styles.log、visual-theme-style.log、visual-root-lint.log、visual-root-unit.log、visual-unit-retry.log、visual-fallow.log。浏览器runner在提前失败时保留对应的failure.json及已完成步骤、运行时错误和DOM摘要。

本轮真实修复：Ocean暗色的sidebar-primary/foreground仅1.88:1，在canonical主题中复用同背景primary的深色foreground；离线classic脚本缺少模块作用域，被注入的window.axe覆盖压缩变量，已用strict闭包隔离。canonical目录是构建期读取，改主题后已重启5184，避免用旧目录覆盖新CSS。静态fixture生成器的临时bundle也移到tmp，防止并行lint误扫第三方bundle。

全仓lint的两个错误为tests/integration/api-key-resolver.test.ts中的未使用apiKeyEventTable，以及tests/consumers/api-key-cli.fixture.mjs中的重新抛错缺少cause。本任务未修改这些并行任务文件。单测完整结果为504文件 / 5764项：501文件通过，5737项通过、3超时、24跳过；定向重跑不代表一次完整全仓绿色运行。Fallow扫描早于本轮最后的主题/导出/打包修复，记录的是共享工作区该次实际结果，没有将它冒充最终源码的精确快照。

当前能力边界：字号与动效参数可本地预览，尚未纳入99项全局token草稿；Storybook薄宿主尚未新增。常规回归不要求截图或AI读图；本轮为布局设计进行过实际渲染观察，截图不替代上述行为和几何断言。

## 历史：完整接入


所属：[完整接入任务](../tasks/coverage.md)。下列结果针对 2026-11-02 的五模块实现；初建的 38 tokens / 4 components 结果不代表当前内容。

### 覆盖模型

- 来源完整性：从磁盘独立枚举基础组件与编辑器非测试源码，对照真实 DOM 的 data-design-source；目录计数不替代渲染或操作。
- 用户路径：可收纳总览 → 模块 → 筛选/操作 → 切回保留；真实 Dialog、AntD Drawer、滚动终点、TipTap 编辑/Markdown/只读/静态高亮。
- 草稿：99 tokens，default/ocean × light/dark 隔离；实际读取 JSON/CSS 下载、清空再导入；未知项、非法值、循环引用原子拒绝。
- 资产：157 个绑定；用途/类型过滤、来源许可、缺失/回退、双模式 token 实际传播与选择保留。
- 可访问性：五模块、四风格/明暗上下文；编辑器追加四个子视图，共 32 个页面状态，WCAG 2 A/AA + 2.1 AA 标签。报告保留 incomplete；自动检查不等于完整无障碍认证或任意编辑配色都合格。
- 几何：390/1024/1440px 实际编辑与草稿弹窗；1440px 宽下 600/900/1200px 高度的独立目录滚动，无误增 document scroll。
- 宿主：开发服务与 file:// 离线产物跑同一聚合入口；无 pageerror，离线无 HTTP/HTTPS 请求。常规验收不截图或 AI 读图。

### 重跑

~~~sh
pnpm run build:design-system-workbench
pnpm run test:design-system-workbench
pnpm run test:design-system-workbench http://127.0.0.1:5184/
pnpm exec tsrs --noEmit --project tools/design-system-workbench/prototype/tsconfig.json
~~~

浏览器 runner：[聚合入口](../tools/verify-browser.mjs)、[模块与独立来源覆盖](../tools/browser/modules.mjs)、[四上下文可访问性](../tools/browser/accessibility.mjs)、[主题隔离](../tools/browser/themes.mjs)。JSON 报告与实际下载位于仓库 tmp/design-system-workbench/，不作为生产来源。

### 当次结果

| 检查 | 最终结果 |
| --- | --- |
| 聚合 Vite/离线构建 | exit 0；217.03kB CSS、2658.40kB JS（JS gzip 833.76kB），保留大包提示 |
| 在线浏览器 | exit 0；12 组场景、32 个可访问性状态，零 violation / pageerror |
| 离线 file:// 浏览器 | exit 0；同样 12 组 / 32 状态，零 violation / pageerror / HTTP(S) 请求 |
| 独立来源完整性 | 基础组件32/32、编辑器88个非index TS/TSX来源、40 SVG；公共类27目录条目，条件布局变体实际切换 |
| 几何 | 390/1024/1440px 文档与弹窗无横向溢出；600/900/1200px 高度目录分别357/657/957px，文档高度等于视口 |
| 独立原型 TypeScript、定向 Oxlint | exit 0；聚合工具显式使用项目规则，取消临时配置中的 tools 排除 |
| 工具 SCSS | exit 0，0 error / 212 warning；集中在旧 shell 的数值，新增模块局部 tokens 不宣称清除原型所有样式债务 |
| 全仓 lint | exit 0；含生产 styles、57目录/406导出索引一致性及governance检查 |
| 全仓 typecheck | exit 0 |
| 单测 | 完整运行499文件通过、2项超时；两文件单worker复跑12/12通过；后续编辑器/静态正文定向41/41通过 |
| Fallow | 已完成，exit 1；共享工作区发现与审计时点说明见下文 |

报告：tmp/design-system-workbench/live-report.json、offline-report.json；构建/浏览器/定向检查分别为 coverage-build.log、coverage-live.log、coverage-offline.log、coverage-types.log、coverage-scoped-lint.log、coverage-styles.log。

可访问性报告保留 aria-prohibited-attr、color-contrast、aria-hidden-focus、aria-valid-attr-value 的 incomplete，不能宣称自动完成全部判断。编辑器局部8状态是单模块scope，聚合32状态还包含工作台外壳，故 incomplete 结果不同。

| 定向交付 | 已有证据 |
| --- | --- |
| 基础/公共类 | [zaloga 结果](../tasks/tokens-styles.md#交付结果)：99 tokens、7 组行为、真实 Drawer/滚动/RTL/compact 与类型/lint/styles |
| 基础组件 | [组件结果](../tasks/components.md#交付与验证)：32/32、真实表单和 overlays、四主题 popup、390/矮屏；ARIA 回归已修 |
| 编辑器 | [编辑器结果](../prototype/modules/editor/verification/README.md)：真实格式/历史/链接/表格/Markdown/本地媒体、静态语法和 40 SVG；独立来源覆盖包含 SCSS |

当次全仓检查日志位于 tmp/design-system-workbench/：
full-lint-final.log、full-typecheck-final.log、full-unit.log、unit-timeout-retry.log、coverage-fallow.log。
完整 unit 499 文件通过、2 文件各一项 5 秒超时；单 worker 重跑这两文件，12 项全部通过，未修改超时阈值。不能把定向重跑写成一次完整全仓绿色运行。

当次补充的编辑器/静态正文回归 5 文件 / 41 项通过（editor-regression-unit.log），包含 checkbox 名称/嵌套/转义、AlertBlock 和 CMS 渲染。

Fallow 已覆盖当时的共享工作区（3629 个变更文件），退出 1：80 dead-code、509 complexity、95 clone groups、150 diff-risk。包含工作台的复杂度与 Vite 配置动态发现限制，不是全仓通过；扫描完成后仍有本轮静态 a11y 修复，最终修复由相应 lint/types/unit/browser 证明，不把该扫描冒充最终源码的精确快照。

### 已定位并修复的问题

- 多个开发宿主共用 Vite 优化缓存导致 504：各验证宿主采用独立 cacheDir；忽略验证/产物目录的热刷新。
- 离线 classic script 的 Annex B hoist 破坏 AntD CSS parser：内联脚本显式保留 strict 模式。
- 绝对定位子节点使文档误增高度：画布建立 containing block，保留独立滚动，不通过隐藏 html overflow 掩盖问题。
- CommandList / Skeleton 的名称语义：提供 listbox 名称和真实 group role。
- destructive Alert 正文、完成项透明度、代码关键字与暗色链接：在 canonical 来源修复，编辑/静态消费一致。
- 静态 TaskItem checkbox 名称：共享扩展补充序列化名称；fixture 仅演示合法背景/前景配对，不用工作台 CSS 隐藏生产缺陷。

当前边界：未验收整个 SaaS 应用部署/业务 E2E；AntD 只使用上游明暗算法；本地媒体回调不代表 CMS 上传服务；图片/sprite 空目录不是已有资源覆盖。完整离线包体积提示保留，未声称性能预算或人工视觉设计评审通过。
