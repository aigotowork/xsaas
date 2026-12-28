---
schema: task
status: completed
agent: uitest-zaloga
description: Replace generic token cards with visual scales and directly comparable specimens
---

# 基础视觉表达

目标：用户看形状、留白、文字和运动就能理解样式，而非读取大量CSS值/解释。旧分类是工作台按源码层手工归类，不是正式设计模型；可按用途重组展示，但保留草稿契约与完整token发现。

Owner：prototype/modules/foundations（catalog.ts/source读取/验证维持契约；必要展示元数据独立文件）。主控改shell、检查器和整体验收，其他模块只做减文案。不要新建生产token/样式来源，不安装新依赖。

FoundationsModule接受既有WorkbenchModuleProps，主控可新增selectedToken?: string供选中同步。额外导出TokenVisual({token: Token,value: string,compact?: boolean})，用于右侧检查器；上层提供当前完整CSS变量上下文，样本通过真实CSS计算引用，不手写另一套值。精确签名提前反馈。

表示选择：
- 颜色：色对/文字与表面，不只孤立色块；别名折叠索引，默认画布优先语义值，完整99项可通过高级索引发现。
- 间距/尺寸：真实标尺和长度、padding/gap/宽度的实际场景；超大内容上限以刻度或可滚动1:1预览显示，不能全都min(100%, value)变成相同长度。缩放必须显式有刻度/倍率。
- 圆角：不同曲率真实轮廓与角部基线；字体：可读的中英文/数字实字样；边框：真实线宽；网格：真实间距。
- 字号：仓库现仅有font栈，字号来自Tailwind标准尺度，优先展示实际text-*计算结果且明确归属，不能伪装为可保存的自有token；可提供本地样文/比例预览。
- 动效：若非本模块运行时token，呈现现有正式动画/变量效果、重放与减少动态效果，不凭空宣称草稿能保存未有契约的值。主控可单独做motion检查器，不强求你扩展范围。

UI：一层紧凑的用途分类；对比区域直接展示样本/名称/值，点击定位检查器。删除泛化描述/重复来源/每格长段注释。来源/引用放低频details。避免和全局目录重复搜索树。键盘可选中、窄屏不横溢出。

参考开源/官方方案须读取真实资源：Radix Themes playground、Adobe Spectrum token文档、Chrome DevTools CSS/box model；只提取适合此工具的布局与交互。不照搬依赖，不把研究文字塞入产品UI。研究结论追加现有research.md（你拥有该新增段落）。

只跑模块定向类型/styles与有意义浏览器验证；不跑全仓、Fallow或主控聚合构建，不操作共享5184。交付稳定源文件与准确API后主控整合。

## 展示契约与布局（zaloga）

`modules/foundations/index.ts` 继续导出 `FoundationsModule`，新增 `TokenVisual({ token, value, compact = false }: { token: Token; value: string; compact?: boolean })`。上层需提供完整当前风格/模式的 CSS 自定义变量；组件只设置自己的样本值，不接管主题或草稿。视觉部件无可聚焦控件，父级可直接放进 token 选择按钮。紧凑模式复用相同语义图示，减少辅助刻度。

画布以颜色、间距、尺寸、描边、圆角、字体六个用途分组。语义 token 默认显示；Tailwind 适配别名放可展开的完整索引，保留99项发现与来源。全局目录拥有搜索，模块不再复制搜索树。每行呈现名称/真实样本/当前值，说明和引用合并到一个低频来源索引。尺标在1:1可展示时采用真实像素长度，内容上限等大值按容器缩放并显式给出倍率与终点刻度；padding/gap、border、radius、font和color使用对应的CSS属性。


## 实现与交付

2026-11-02：本任务交付完成，源码已冻结并交给 vofuro 进行聚合。`catalog.ts`、草稿验证和生产 tokens 未改；不改 shell/主 runner，无新增依赖。

- 六个运行时用途页加独立「动效」页。默认展示用途变量；font-sans/display/mono 即使定义在 adapter 中也属于主展示，不藏入别名索引。完整99项通过用途页与一个展开索引可发现，来源/引用只在该索引展开。全局选择会同步分类、选中样本和必要的别名展开。
- `visuals/token-visual.tsx` 是画布与右侧检查器的共同入口；`presentation.ts` 拥有展示分类/色对关系，`use-length.ts` 通过 ResizeObserver 观察真实长度及父级宽度，引用表达式不变时也能响应上游值变化。样本没有可聚焦控件，由外层语义按钮选择。
- 标尺以真实像素长度显示，超容器时标出倍率和端点数值；详情/编辑两种大上限保留各自度量。padding/gap、页头高度、边框粗细、网格、圆角与offset分别使用真实属性。派生圆角有同屏 sm/md/lg/xl 对比，轮廓有直角基线。
- 三套font栈显示中英文与数字实字样；Tailwind text-xs到text-3xl是实际工具类，仅本地可改样文，跨用途页保留，不冒充可保存token。MotionLab来自主控的正式动效样本，入口独立且保持挂载，不扩大99项draft。
- 颜色使用成对表面和文字。旧营销edge配色对小号说明不足4.5:1，不改变生产值；去掉冗余小号说明，保留28px真实Aa与实际色对。用户任意配色仍可能不足对比，不能把这些样本当作自动保证所有设计合格。
- 开源依据与取舍已追加[研究记录](../research.md#可视化调节与基础样本2026-11-02)：实际读取Radix ThemePanel、Spectrum token/spacing页面、DevTools MetricsSidebarPane源码。Chrome文档超时与Raw CDN失败明确记录，没有把未读资料当证据。

## 定向验证

| 检查 | 实际结果 | 证据 |
| --- | --- | --- |
| 独立 workbench 类型检查 | exit0 | [typecheck](../verification/visual-foundations/typecheck.txt) |
| 模块Stylelint | exit0，0 warning/error | [styles](../verification/visual-foundations/stylelint.txt) |
| 模块Oxlint + type-aware | exit0，真实项目配置取消tools排除；没有规则suppression | [lint](../verification/visual-foundations/oxlint.txt) |
| 视觉浏览器 | 10组通过，99项可发现；真实/缩放长度、间距引用联动、padding/gap、页头/网格、线宽/派生圆角、font/Tailwind实字样、色对、键盘选择、MotionLab入口 | [报告](../verification/visual-foundations/browser-report.json)、[输出](../verification/visual-foundations/browser.txt) |
| 紧凑/响应式 | 220px检查器复用真实部件；七用途页390/640/1280px无横向溢出 | 同上报告 |
| 模块axe | 6种运行时用途各14–16项通过，0 violation；圆角仍有aria-prohibited-attr incomplete；未将其宣称完整无障碍认证 | 同上报告 |
| 原有定向回归 | 7组通过，保留4上下文JSON/CSS往返、严格值/引用验证与公共类行为 | [baseline](../verification/visual-foundations/baseline.txt) |

验证入口：先启动 `modules/foundations/verification/server.mjs`（独立5197及独立Vite缓存），再运行同目录 `visual.mjs`；原有 `verify.mjs` 已同步新的发现/选择方式。0 pageerror、0 HTTP错误。未跑全仓、Fallow或聚合build，没有操作共享5184。临时Oxlint配置已删除，5197已停止。后续7用途×4上下文与离线聚合由主控承担，不把本轮局部通过作为其替代。
