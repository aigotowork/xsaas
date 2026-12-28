# 编辑器模块验证

归属：[editor Task](../../../../tasks/editor.md)。入口 [index.ts](../index.ts) 导出 `EditorModule` 和 `editorCoverage`；只消费统一 `WorkbenchModuleProps`。

## 结构与状态

编辑 / 节点静态 / 图标 / 来源与契约四个本地页签，保留同一 TipTap 实例。编辑区由样本/只读控制、可滚动工具栏、独立滚动文档、JSON 披露组成；窄屏保持操作与内容在同一工作区。完整样本提供 H1–H6、七种 mark、高亮/背景/链接、引用、三类列表、代码、分隔线、表格、五种提示与嵌入图片。

真实基础扩展来自 `getTiptapBaseExtensions`；编辑态使用 `AlertBlockEditorExtension`，追加 `Markdown`、`PasteMarkdown`、`NodeBackground`。本地 `imageUpload` node view 只适配真实 `ImageUploadButton` 的插入协议，显式按钮插入内嵌图片，不提供上传/媒体库服务。utilities 保留真实签名与行为索引，未声称它们有独立视觉结果。

AntD 使用真实 `App`、`ConfigProvider`、default/dark algorithm；翻译用真实 `IntlProvider` 和 canonical zh 的 `Client.Admin.Editor` 子树。Ocean 改变 CSS，未配置独立 AntD seed。TipTap token 从权威 SCSS 的声明块读取后绑定模块 scope；节点样式通过嵌套 Sass 加载。嵌套 tooltip 挂到最近弹层内，随父层隐藏，避免高亮色板关闭后留下越界提示。

静态固定 HTML 由 canonical `StaticCodeBlock`、`AlertBlockExtension`、`HorizontalRule` 和共享扩展在 Node 中生成；浏览器不导入 server-only 静态代码扩展。当前文档的静态预览使用 `editor.getHTML()`，明确不含服务端语法 token。

## 检查结果（2026-11-02）

| 检查 | 结果 |
| --- | --- |
| 原型 TypeScript：`pnpm exec tsrs --noEmit --project tools/design-system-workbench/prototype/tsconfig.json` | exit 0 |
| 模块 Sass：`pnpm exec stylelint tools/design-system-workbench/prototype/modules/editor/*.scss` | exit 0，无 warning |
| `generate-static.mjs --check` | canonical 静态 HTML 与 fixture 一致 |
| 独立模块离线构建 | exit 0；真实 TipTap / AntD，单 script + stylesheet；保留 chunk 体积提示 |
| Chromium offline `file://` | PASS；无 pageerror、console error、外部请求 |
| 实际操作 | 七类 mark 的真实工具栏；重点执行粗体/撤销/重做、高亮、节点背景、链接、标题/任务列表、任务勾选、表格行列添加、提示标题/正文/样式、代码语言、Markdown paste、媒体 callback、只读、页签内容保留 |
| 静态与覆盖 | 40 个真实图标 SVG；独立枚举 110 个非测试 TS/TSX/SCSS 源文件，对照实际样本/契约 DOM 来源；五类提示与 StaticCodeBlock 的真实 hljs token |
| 响应式 | 1280×900 主流程；390×640、900×500 × default/ocean × light/dark，无横向溢出；真实链接弹层可开关并保持视口内 |

## 重跑

```sh
node tools/design-system-workbench/prototype/modules/editor/verification/generate-static.mjs --check
node tools/design-system-workbench/prototype/modules/editor/verification/build-offline.mjs
node tools/design-system-workbench/prototype/modules/editor/verification/verify-browser.mjs
```

离线验证产物写到 `tmp/design-system-workbench/editor/`，不放入运行源码。构建保留 strict 语义：classic 内联脚本必须加 `"use strict";`，否则 AntD CSS parser 的块内函数在非严格模式下出现 Annex B hoist。聚合工具的修复已交给 vofuro。

未运行全仓检查，也不将局部检查视为 shell、聚合离线产物或完整无障碍验收。局部 5187 服务已停止，无残留 `.build` 或离线 HTML 在模块源码目录。

## 静态可访问性修复（后续验收）

- 新增 canonical `nodes/list-node/task-item-extension.ts`，由 `getTiptapBaseExtensions` 统一注册；静态 checkbox 用宿主 `a11y.checkboxLabel` 或直接首段任务文字命名，空任务保留非空 schema 标识。编辑 node view、嵌套、checked 与 Markdown 继续复用上游。生产 CMS 的共享静态任务输出因此也获得可访问名称，未改业务行为。
- fixture 节点背景改成 `var(--background)`，与文档 `--foreground` 配对。局部语法前景、代码背景覆盖全部移除，展示 canonical node SCSS。AntD App 同步传入的 canonical values，防止嵌套 `.dark` 选择器把 Ocean 覆盖回 default。
- 生成器重新生成静态 HTML，包含主控的 Alert 修复；未手改 HTML。目录元数据和 `@aiusage` 生成索引已更新，覆盖自动包含新节点源码。当前 103 个非测试 TS/TSX（其中 15 个 index.tsx），加 8 个 SCSS 共 111 个源文件。
- 定向 unit：TaskItem 5 项与 CMS renderer 16 项通过；随后首段标签调整的 5 项重跑通过。原型类型检查与目标 Oxlint/Stylelint 通过。未运行全仓检查。
- `verify-static-accessibility.mjs` 在离线文件中检查完整 fixture 的静态与编辑文档 × default/ocean × light/dark：8 个上下文 axe WCAG 2 A/AA、2.1 AA 均零 violation、零 incomplete，checkbox 名称与 checked 状态通过，背景段落单独 color-contrast 有 pass。切换主题后先完成有限动画，避免取样中间色。证据：`tmp/design-system-workbench/editor/static-accessibility.json`。

```sh
node tools/design-system-workbench/prototype/modules/editor/verification/verify-static-accessibility.mjs
```
