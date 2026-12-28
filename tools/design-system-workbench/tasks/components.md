---
schema: task
agent: himize
status: complete
description: Render all canonical foundation component modules in a grouped workbench catalogue
---

# 通用组件接入

先读 coverage.md。用户要完整接入，而非再解释未覆盖范围。负责 prototype/modules/components 内全部设计/实现/局部 fixture、preview、样式和有意义的定向验证；不写 shell 或聚合 runner。

以 packages/ui/src/components 七个目录/32 个模块为完整清单。使用生成的 AGENTS、声明 @aiusage、真实签名确定用法。每个模块都有用途、来源、状态标签与真实实现；交互模块可直接操作，必要时展开局部详情，避免一个 Tab 堆 32 个大空白卡片。默认/禁用/错误/选中/展开等按契约选择，fixture 注释说明场景假设。不能为了清单覆盖只写名字或源码链接。

入口导出 ComponentsModule，接受 ../../module-contract 的 WorkbenchModuleProps。可 export componentCoverage 数组供主控验收；包含 id、source、category、states。不要改生产组件，除非已确认阻断规范使用的缺陷并先反馈。Portal 需让真实 popup 消费当前画布主题/变量，不能声称 body 上默认色等于被编辑的色。所有控件要有可访问名称，overlay 有 title；表单使用实际 provider。

复用 shadcn skill 和原组件；不安装新组件或依赖、不触及业务目录。可以自起临时本地小入口验证自己的模块，但不用共享 5184 服务。只做定向类型/行为检查，整合与全仓检查由 vofuro 执行。准备好后报告真实覆盖清单、运行入口、必要限制和实际检查结果。

## 实施模型

- `prototype/modules/components/index.ts` 导出 `ComponentsModule` 与 `componentCoverage`。七类筛选、搜索与来源详情采用局部披露；筛选隐藏而不卸载预览，保留本地工作。
- `catalog.ts` 为每个规范源文件绑定实际 Preview，DOM `data-design-source` 与其同源。`previews/` 按七个规范目录拥有 fixture、状态与操作；不复制生产组件。
- `preview-theme.tsx` 将画布 mode/values 传给每个真实 portal popup；Toaster 使用显式 mode 与画布变量。Form 挂载真实 RHF provider 和 AppIntlProvider。
- Sidebar 使用支持的 `collapsible=none` 内联模式，操作展示导航选中和禁用，避免占据宿主视口。Command 根未公开；其真实导出 slots 在同一个 Base UI Combobox provider 下组合，由 fixture 显式筛选。
- canonical locale provider 的站点 URL 环境读取需要 Vite define；已报 vofuro，主控已补公开键 `process.env.NEXT_PUBLIC_SITE_URL` 的空值。无生产文件变更。

## 交付与验证

完整清单由 `prototype/modules/components/catalog.ts` 拥有，真实源文件覆盖为 **32 / 32**：actions 3、data-display 4、feedback 4、forms 6、layout 4、navigation 4、overlays 7。每项都有用途、来源、可见状态标签与真实渲染；模块数按磁盘 `.tsx` 文件独立枚举，对照 DOM source 属性，无别名计数。

```sh
# 自动启停临时本地服务；不使用共享 5184
node tools/design-system-workbench/prototype/modules/components/verification/browser.mjs

# 仅编译本模块、局部验证入口及其真实依赖
pnpm exec tsrs --noEmit -p tools/design-system-workbench/prototype/modules/components/verification/tsconfig.json

# 局部样式检查
pnpm exec stylelint tools/design-system-workbench/prototype/modules/components/*.scss --max-warnings=0
```

| 检查 | 实际结果 |
| --- | --- |
| 定向 TypeScript（含验证宿主） | 通过，0 diagnostics |
| 定向 Oxlint | 通过；使用根配置的同一规则集，临时移除 `tools/**` ignore，仅检查本目录 |
| 局部 Stylelint | 通过，0 errors / 0 warnings |
| 七组筛选、搜索空态/恢复、隐藏保留计数、token 回调 | 通过 |
| Checkbox、真实 RHF + locale provider 验证错误/恢复、Label 聚焦、Select 选择 | 通过 |
| Accordion、Collapsible、Pagination、内联 Sidebar、Tabs | 通过 |
| AlertDialog 确认、Dialog 编辑/保存、菜单复选、Command 搜索/空态/选择、Sheet 笔记、Tooltip 点击与可访问描述 | 通过 |
| default/ocean × light/dark 的实时 popup token 覆盖 | 四种组合均通过，真实 Popover computed background/primary 与编辑值一致 |
| Sonner 撤销、Skeleton 完成、Spinner 显示/隐藏 | 通过 |
| 390×700、1000×480 | 文档 scrollWidth 分别为 390、1000，无水平溢出 |
| runtime / external requests | 0 runtime errors、0 外部请求 |

保留的 `verification/browser.mjs` 可重复执行，基于规范文件系统独立验覆盖；`verification/main.tsx` 和 Vite 配置仅供该局部宿主，生产入口不会导入。临时服务采用独立 `node_modules/.vite/design-system-components` 缓存，避免和聚合预览互相覆盖依赖产物；runner 自动关闭服务与浏览器。曾检查 command 预览实际像素，修复简单卡片被同排较高样本拉伸的问题；临时截图和实验文件已清理。

局部限制：Sidebar 只展示 supported inline 模式，不声称验证 desktop 固定侧栏和 mobile sheet 分支；Command 以公开 slots + 原生 provider 组合，未改动私有 export；ShinyButton 保留原有动画/样式契约。全仓、离线构建、最终 shell 导航验收由 coverage.md 的 vofuro 聚合任务负责。无 shell/runner/生产组件/依赖变更。

## 聚合可访问性回归修复

聚合 `live-report.json` 的 `#_r_1b_` 经真实 DOM 定位为 CommandList 的 `role=listbox`；为该结果列表提供 `aria-label="本地命令结果"`，保留原输入自己的搜索名称。Skeleton 的具名内容容器补充 `role="group"`，使 label 与 busy 状态归属于真实内容组。局部 browser runner 新增默认 light/dark 两种模式的 `aria-input-field-name` / `aria-prohibited-attr` 定向 axe 回归；生产 Alert 的 dark 对比度另由 vofuro/lovito 负责，不在 fixture 隐藏颜色问题。

修后定向检查：两种默认模式的两条 axe 规则均 0 violations；按名称查询 listbox 成功、Skeleton 内容组的 busy 从 true 切到 false 成功；局部 TypeScript 0 diagnostics、diff whitespace 检查通过。临时浏览器与 ephemeral 服务均已关闭，无 `.check` 或构建产物写入运行源树。
