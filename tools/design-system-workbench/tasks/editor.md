---
schema: task
agent: dsworkbench-vagura
status: completed
description: Expose reusable TipTap infrastructure and renderer adapters through working editor specimens
---

# 编辑器接入

先读 coverage.md。负责 prototype/modules/editor 内设计、实现、fixture/preview、样式和局部验证；不写 shell、其它模块或聚合 runner。

接入 packages/ui/src/editor 的真实节点、控件、扩展和图标，含完整图标陈列、格式/结构/表格/历史/媒体控件和节点静态内容。用最小真实 TipTap Editor 注册所需扩展，受控 fixture 保持本地，不依赖 CMS 请求或业务服务。控件已有 Ant Design App/ConfigProvider 与 i18n adapter 依赖，应提供真实最小展示适配，并清楚区分 CSS 风格与 AntD 算法能力；不能声称 Ocean 自动换了独立 AntD seed。

入口导出 EditorModule，接受 ../../module-contract 的 WorkbenchModuleProps。可 export editorCoverage 数组给主控验收，记录 source、kind、supported states。媒体控件若需要宿主上传能力，采用明确的本地 fixture callback/只读状态，并保留真实组件行为；不伪造上传成功。utilities 无视觉输出，提供其实际契约索引；不要把只列名字当节点/控件渲染覆盖。

复用项目库与实际内容扩展；不安装依赖、不触及生产 CMS 行为。样式/变量只在编辑器模块生效，不能污染工作台外壳。可自起临时入口进行定向类型/真实编辑操作验证，不操作共享 5184。最终报告真实覆盖、必要宿主能力与检查；全仓运行由 vofuro 负责。

## 已交付的模块

真实编辑/静态/图标/契约四视图已接入并由主控绑定；离线局部操作、四主题上下文、移动/矮屏和嵌套弹层通过。具体边界与定向入口见 [编辑器验证](../prototype/modules/editor/verification/README.md)。

聚合 axe 扩大到静态节点后，发现上游 TaskItem 静态 checkbox 无名称；已增加 canonical 扩展，由共享基础配置注册。名称优先宿主 callback，再取当前任务直接段落，空任务回退 schema 标识；保留 checked、嵌套与 Markdown 契约，静态 HTML 同源生成。新增源码由 DOM coverage 自动发现，生成 AGENTS 索引已更新。

fixture 的背景采用与 foreground 成对的 background；移除工作台自设的代码配色覆盖，真实节点样式直接控制编辑/静态内容。AntD App 内层同步画布变量，避免自身 dark 类重声明遮盖 Ocean。有限动画完成后运行 axe，避免切换瞬间的中间色被误报为最终配色。

最终交付：88 个非 index TS/TSX、103 个含 index TS/TSX、111 个含 SCSS 非测试源文件；40 个真实 SVG。四主题上下文 × 完整编辑/完整静态共 8 状态 axe 零 violation / incomplete；定向类型/Oxlint/Stylelint、TaskItem 5 项及 CMS 16 项回归通过。无遗留临时服务或源码树构建产物，已释放源文件给主控聚合。
