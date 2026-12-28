# 设计系统如何被理解、比较和调整

## 目标与已有基础

使用者需要在一个画布中理解共享视觉语言，比较颜色、排版、形状、基础组件和公共样式，调整参数并保存一个可重放的风格候选。结果应能解释「为什么存在、何时使用、如何组合」，而非一组无说明变量或每个基础组件各自孤立的页面。

现有依据：仓库 [design-system 指引](../../.agent-guides/domains/webdevelopment/design-system.md) 已要求产品表达、foundation → semantic → component 分层、资源归属与单一来源；[Storybook workbench](../../.agent-guides/domains/webdevelopment/design-system.storybook.md) 已覆盖交互设计候选和静态构建。这里补充**目录元数据、总览与编辑、风格草稿**，不再维护一份通用 UI 方法。测试框架边界沿用[之前的 Scenario 方法](../../.controller/testing-methodology/README.md)。

迁移后的来源：packages/ui/src/tokens、themes、styles、adapters 分别拥有尺度、主题、公共样式与适配；components 按用途组织基础组件，editor 拥有通用编辑器资源。所选应用的 host/src/app/globals.css 仅导入共享 CSS。仓库已有统一 tools/storybook 配置，工作台尚未添加薄适配 Story；当前支持独立 Vite 与离线 HTML。管理界面仍使用 Ant Design。单一画布不意味着这些不同所有者必须立刻合并为同一主题。

## 模型与归属

交付边界：`tools/design-system-workbench/` 拥有源码和验证，所选应用的 `.build/design-system-workbench/design-system.html` 是唯一分发文件。独立 Vite 预览继续消费相同源码；单文件 HTML 内嵌脚本、样式与资源，可离线拷贝使用。构建在所选应用 `.cache/` 中暂存，完成后替换交付文件并清理该工具自己的旧输出；编译失败保留上一份 HTML。公共发布结构与统一构建入口见[根 README](../../README.md#构建与交付)。CI 对仓库外拷贝执行已有浏览器场景，产物作为开发文档留存。

```mermaid
flowchart LR
  P[设计原则与决策依据] --> M[Token 目录元数据]
  V[Canonical token 值与主题] --> M
  M --> E[类型化编辑器]
  C[真实基础组件与公共类] --> A[DesignSystemWorkbench / 总览画布]
  M --> A
  E --> D[按主题保存的草稿覆盖层]
  D --> A
  A --> S[Storybook 薄适配]
  A --> H[独立静态 HTML]
  D --> F[独立 JSON / CSS 影子文件]
```

| 对象 | 必要含义 | 本实验 / 后续规范 |
| --- | --- | --- |
| Design principle | 使用者/场景、目标、选择、权衡与例外 | owner 文档保留理由；目录/画布链接并呈现摘要。没有来源的判断明确为提案 |
| Token | 稳定 ID、CSS binding、类型、分类、用途、值/引用、主题、来源、可编辑范围 | CSS 仍是现阶段值来源；独立元数据补分类与用途。DTCG 可成为将来的 source format，迁移后 CSS 才转为生成物 |
| Token dependency | foundation/alias/semantic/component 的引用关系 | 不把计算别名当独立基础值。展示计算来源；修改上游时下游随动；孤立 override 标为断开继承 |
| Class / recipe | 公开用途、真实 selector/variant、消费 tokens、内容/尺寸约束、状态样本、来源 | 只收录有共享语义的公共类/配方，不把全部 Tailwind utility 当作设计系统 API |
| Specimen | 代表性内容与状态、真实组件/类绑定、覆盖说明 | 同一目录数据组装总览；可以按分类分页，但保留跨项比较和「全部」视图 |
| Asset | 语义用途、资源类型、来源/许可、主题变体、回退与消费入口 | `packages/ui/src/assets/` 拥有；工作台复用 inventory/resolveAsset/AssetView，检视状态不等于已修改或暂存来源 |
| Style draft | schema 版本、名称、基础来源指纹、按主题覆盖、时间、状态 | 保存差异，不复制整套源码。未变更值继续继承 base；不是已发布主题 |

元数据与值通过稳定 CSS binding 关联；`$description` 放用途，较长设计理由放 owner 文档，二者链接。分类至少区分 foundation、semantic roles、component/recipe 与局部扩展，再按颜色/排版/间距/形状/层次/动效组织。命名不是强行创建同等数量的目录。作用域、主题和状态是独立维度，不能都塞进树层级。

构建时使用已有 PostCSS SCSS AST 读取有限 canonical 来源：foundation/semantic、default/ocean 和 Tailwind 映射。目录共 99 个运行时变量，包含直接值与派生别名，来源和引用可追踪；四个主题上下文的键集合不一致会阻止构建。未知变量保留为待补元数据的只读条目，不猜测编辑类型；Sass 断点是构建期数据，不进入浏览器覆盖表。此适配器不承诺解析任意 CSS 选择器与级联。

## 一个共享画布，多种阅读深度

默认打开基础画布：颜色、间距、尺寸、描边、圆角、字体、动效按视觉用途组织。模块Tab是唯一导航，总览Tab仅提供五个入口；各模块不保留重复总览。真实样本直接体现CSS属性，点击后由右侧统一检查器调整。抽屉式来源详情提供工程信息，不占用默认操作区域。

静态总览不需要 `play`；静态构建仍可有 JS 编辑、搜索、tabs 和本地导出。默认/disabled 可直接平铺；hover/focus 可作为明确标注的视觉模拟样本并列比较，但只能说明目标外观，不能证明浏览器的指针/键盘会正确触发它们。真实状态转换仍由可操作的 Story/play 或浏览器断言验证。不得通过私有状态开关伪装组件行为。复杂基础组件仍需要自己的真实生命周期示例，业务流程由业务拥有者的 stories 描述。

布局：顶栏风格/明暗/草稿 → 一层模块Tab → 主画布 + 右检查器。变量完整索引与搜索合并到检查器的披露区，基础页不再复制搜索树。检查器提供实际样本、数值/px/rem/滑块和CSS精确输入；别名先计算真实长度，单位切换不产生override。颜色选择读取计算后的颜色，保留原始OKLCH/CSS输入直到实际修改。来源/引用在低频details。

窄屏检查器位于画布前，默认收起；点击样本展开并定位，不跳转另一页。宽屏展开完整目录后，检查器可滚动并让出目录空间，避免矮窗口的过滤栏把列表挤到视口外。

已接入的素材工作区：总览提供五个模块入口；选择模块后移除总览。「资产」模块保持挂载，选中项和过滤状态在导航时保留。语义向量目录位于生产素材 owner 的 `inventory.ts`，只聚合现有导出组件的 `.asset` 及入口，不复制值；工具中的 `prototype/modules/assets/` 拥有交互与展示。两种模式使用各自 token 覆盖独立渲染，显示真实匹配的风格/common 与物理来源。资产风格请求仅检查该资源，不意味着已切换全部 CSS 风格；没有品牌变体时显示缺失，不能伪造换肤。图片/sprite 沿用通用契约和 renderer，正式目录未登记时显示空状态。checklist mask 直接引用已有 CSS 变量；业务 CMS/图库不在此目录。

高度分配由工作台壳层拥有：顶栏、模块Tab、minmax(0,1fr)工作区、状态栏。画布与检查器独立滚动；所有变量默认折叠，展开后列表随视口增长，检查内容最多占侧栏可用高度的55%。窄屏回到文档流。壳层SCSS重写并使用局部语义tokens，移除了前版212条数值warning对应的样式。

工具外壳使用独立工作台 tokens。编辑值只注入 preview root；否则把背景/文字调成同色可能让编辑器也无法操作。真实组件和资源只导入 canonical owner，不为独立 HTML 手写第二套按钮/图标。

## 编辑与暂存契约

当前显示值 = overrides[style][mode][token] ?? baseValues(style, mode)[token]。default/ocean × light/dark 的覆盖分别保存；schemaVersion 2 一次携带四个上下文。恢复当前上下文不丢失另一个风格或模式。编辑是内存状态，导出的 snapshot 才是文件，不能把“已修改”“已保存”“已采用”混称暂存成功。

| 动作/状态 | 结果与限制 |
| --- | --- |
| 输入有效值 | 只改选中主题下的受管 token；画布即时显示，变更数量更新 |
| 输入无效值 | 保留输入供修正，显示错误；不应用该值、不覆盖上一次有效草稿、不允许将该输入当成已暂存 |
| 重置选中 token | 删除这个主题的 override，恢复 canonical 值 |
| 恢复此主题 | 清理选中主题的所有覆盖；另一主题保留 |
| 导出 JSON | 按主题覆盖、基础来源指纹与 schema version 形成可导入影子文件；下载完成不等于用户已将其纳入仓库 |
| 导出 CSS | 输出四个风格/模式作用域下的受管变量覆盖；是应用候选，仍需人工 review 与主题验证 |
| 导入 JSON | 验证版本、基础指纹、已知 token/主题、类型和值；全部验证后一次替换，不局部悄悄接受 |
| 基础指纹不同 | 显示冲突并拒绝自动重放；由用户/后续工具对比及 rebase，不能悄悄把旧草稿覆盖到新基础上 |

风格草稿优先采用独立 `draft-name.theme.json` 与生成 `draft-name.theme.css`，形成可 review 的差异。在拥有者采纳后才成为命名主题或更新 base。长期正式样式需要验收记录、暗色/焦点/对比度、组件和消费页面检查；不把暂存文件自动当作已验证设计系统。

浏览器不能无授权地写回任意工程文件。离线 HTML 用 Blob 下载并以 file input 恢复。若后续真需要直接写目录，可用 File System Access API：用户选择工作目录 → 明确目标文件名 → 写入新的影子文件 → 保留写入失败/取消反馈；API 支持与安全上下文必须实测。另一种是本地 dev server/CLI，限制写入工作台的 drafts 目录。两者都不能伪装成纯静态网页有任意文件系统访问能力。本轮未实现目录写入或源码提升操作。

## 当前实验的选择与反例

本实验复用现有 React、Vite、Tailwind、Lucide 和基础组件。Native color input 仅提供 sRGB/hex 便捷入口；原始 OKLCH/CSS 输入保持为值权威，不把旧值先转换成 hex 再覆盖。生产编辑器可替换为 Color.js 等支持宽色域/OKLCH 的控件；不为验证 token 传播而自行实现颜色空间算法。

公共类 bg-grid 消费 --border、--grid-cell-size 和 --grid-line-width，可直接验证颜色和尺寸传播；text-balance 是排版行为，没有虚构的颜色参数。后台样本使用真实 App/Drawer，scroll-fade 的倍率类与方向基础类组合使用；不是每个 class 都能任意调参。

单纯枚举 `getComputedStyle()` 可以找到最终值，却丢失意图、引用与来源；单纯扫描 CSS 可以发现候选，却不能生成可信用途说明。反过来，先手写一份包含全部值的 JSON 再独立维护 CSS 会制造第二个真相来源。这两种办法都不采用。

本次完成条件是：设计模型能被具体原型验证；离线打开、按主题调整、真实组件/公共类传播、无效值拒绝和导出/导入路径有实际证据。它不包含安装 Storybook、重构生产 tokens、统一 AntD/编辑器主题、完整无障碍审计、自动设计验收或将草稿写回工程。

## 当前模块结构

Shell 拥有风格/明暗、草稿、选中 token 和导航。五个模块接受同一 WorkbenchModuleProps，首次访问后保持挂载；筛选只隐藏样本，避免切页清空本地工作。基础组件按 canonical 七个目录分组，每个生产模块对应真实预览和来源，包括 Base UI 与 AntD 原生标签集合；公共样式目录记录 27 个条目，条件变体按真实布局控件切换。

编辑器使用真实 TipTap/AntD/翻译适配；媒体是本地演示回调，utility 只展示契约。静态代码 HTML 在 Node 构建阶段通过正式 renderer 生成，避免浏览器引入 server-only 模块。40 个编辑器 SVG 通过 canonical 资源使用，不复制图标。组件验证共用独立磁盘来源发现，排除 Storybook、test/spec、fixture 和 preview 辅助文件，与所有实渲染样本的来源精确匹配；新增生产模块必须接入真实样本。编辑器验证另核对非 index TS/TSX 来源与局部 SCSS。

完整离线包内嵌全部 JS/CSS，体积约 2.7MB JS + 0.23MB CSS；接受 Vite 的包体积提示，不隐藏阈值。classic script 放入 strict 闭包，保留模块作用域并避免 AntD CSS parser 的 Annex B hoist 问题；注入 axe 等工具的全局对象也不会覆盖压缩后的局部变量。各局部 Vite 宿主使用独立依赖缓存，验证产物不触发主预览刷新。

## 视觉表达与草稿边界

CSS值与用途分类是不同维度。目录仍记录来源层级；画布采用视觉用途，font栈虽来自adapter也直接进入字体展示。Tailwind输出别名保留在完整索引，避免默认重复呈现同一色对。

TokenVisual由画布与检查器共用：色对与字样、padding/gap盒模型、描边、圆角/减量、网格、实际长度/带刻度缩放。使用ResizeObserver观察引用和容器变化，缩放显示倍率，不把不同的大尺寸全压成相同的无单位条形。

字号来自实际Tailwind text-*，样文可改且切组保留；未伪造新的字体大小token。MotionLab从既有SCSS读取transition/motion默认值，消费编译后的真实keyframes；提供时长、缓动曲线、重放/暂停/拖动进度，并遵从减少动态效果。当前局部回放设置不写入99项全局草稿。对应正式tokens若后续统一，由其owner补类型/作用域/导出契约后再接编辑协议。

参考方法与实际读取来源见research.md的可视化调节章节：Radix ThemePanel、Spectrum spacing/token语义、Chrome DevTools MetricsSidebarPane。采用其表示方式，不引入另一套设计系统或浏览器协议。
