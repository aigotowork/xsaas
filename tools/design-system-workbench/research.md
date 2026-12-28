# 标准与开源工具取舍

检索日期：2026-11-01。仓库没有 Storybook 依赖或配置；本次以 npm registry 元数据和标准/官方文档确认工具职责，没有安装依赖。工具版本会变化，采用前必须按当时项目版本重查。

| 方案 | 能提供什么 | 不能替代什么 / 本次判断 |
| --- | --- | --- |
| [Design Tokens Community Group format](https://www.designtokens.org/TR/2025.10/format/) | 有类型化 `$value`、用途 `$description`、Group、引用/alias 等结构；可作为跨工具的 token 数据交换格式 | 不定义本项目的视觉原则、命名语义、组件状态目录或编辑工作流。**推荐作为将来跨平台 token source/交换契约评估，不要求现在把 CSS 搬成 JSON。** |
| [Style Dictionary](https://styledictionary.com/)（registry 版本 `5.7.1`） | 将 token source/transforms 编译为 CSS、JSON、平台变量等目标 | 是构建/转换工具，没有交互画布、文档选择或草稿工作流。等需要维护两种以上平台输出时再采用。 |
| [`storybook-design-token`](https://www.npmjs.com/package/storybook-design-token)（registry 版本 `5.0.0`） | 插件描述为从 stylesheets 与 icon files 生成 token 文档 | 可缩短色板/资源展示工作；不产生经过审核的用途和设计理由，不负责编辑、继承冲突、主题差异或风格暂存。已有 Storybook 时适合作为候选 addon，不是工作台本身。 |
| [Storybook Args / Controls](https://storybook.js.org/docs/writing-stories/args) 与静态构建 | 一份共享 Storybook 可呈现组件画布，并在浏览器里提供 Controls；静态 build 是完整可交互的站点，便于独立部署 | 普通 story args 只知道声明过的 story inputs，不会自动把任意 CSS var、安全约束、来源和设计元数据变成完善的 token 编辑器。独立打开一个生成的单文件 HTML 需要额外 bundling；Storybook 自身不是单文件。 |
| [`react-colorful`](https://www.npmjs.com/package/react-colorful)（registry 版本 `5.8.1`） | 小型 React/Preact 色彩选择器、常用 sRGB/Hex/HSV 输入 | 是选择控件，不是 token 工作台；常规组件的颜色模型不覆盖保真 OKLCH 编辑。当前原型优先保留 CSS/OKLCH 文本值并把原生 sRGB picker 当便捷输入。 |
| [`colorjs.io`](https://www.npmjs.com/package/colorjs.io)（registry 版本 `0.7.1`） | 色彩解析/转换与现代色彩空间计算，可支撑 OKLCH、色域映射和对比度检查 | 是颜色模型工具，不是 UI 组件。若用户确定需要宽色域/对比度门控，应让库处理色彩数学，再搭配受限 picker。 |
| [Tokens Studio transforms](https://github.com/tokens-studio/sd-transforms)（registry 版本 `2.0.3`） | 把 Tokens Studio 的输出映射进 Style Dictionary pipeline | 只有团队确实将 Figma Tokens/Tokens Studio 作为设计师输入时才需要。当前没有该来源，不应为假定的同步链路先加依赖。 |

## 建议的组合

- 短期保留 CSS 为现有运行时 source，先为受管变量补类型、用途、owner、theme、引用和 editability metadata；缺失说明的项目要显式标记，不能由扫描器猜测。
- 将 token tree 作为 source 还是 CSS sidecar，需看 CSS AST、别名、深色主题与 CSS-in-JS/AntD/编辑器边界能否可靠表达。只有一个权威值 source；如 DTCG JSON 成为 source，CSS 才应成为生成物。
- Storybook 复用一个 design-system root/config，主入口是一张 composed 总览画布；单个基础组件 story 可作为原子链接和运行检查，不必让目录看起来像一件组件一个孤立的产品文档。
- `storybook-design-token` 可负责部分只读 token 呈现；工作台从同一 token registry 扩展受约束编辑和 draft。切勿同时手维护 addon 的 token 展示与独立色板数据。
- Storybook static build 已是可独立打开/部署的静态站点；若真要求一个 file:// 单 HTML，本次原型验证的 Vite bundle + inline CSS/JS 是可行路径，但要让生产组件、静态资源和 CSP 策略满足自包含条件。部署目录通常比巨大单文件更易维护。
- 主题/草稿和 token scope 是数据模型；Storybook 与 HTML 是两个 renderer。HTML renderer 必须从同一 registry/build artifact 生成，不再复制组件和 token source。

## 当前本地证据

原型不证明第三方 addon 与仓库的 Vite/Vinext、Tailwind 4 和 RSC 配置兼容，也不证明其 metadata 格式。当前只复用已安装的 Vite 8、React 19、Tailwind 4、Lucide 和 `packages/ui/src/components/` 组件。正式引入 Storybook 后，需用安装版本单独验证 builder、CSS token discovery、theme toggles、static asset paths、a11y addon 和浏览器 Controls。

## 可视化调节与基础样本（2026-11-02）

这轮针对用户反馈的「同形方块无法表达尺度、按源码层分类难找、解释挤占画布」读取了实际开源代码和官方设计文档，没有安装依赖。

| 实际阅读来源 | 可采用的交互 / 表达 | 本工具的处理与边界 |
| --- | --- | --- |
| [Radix Themes ThemePanel 源码](https://github.com/radix-ui/themes/blob/main/packages/radix-ui-themes/src/components/theme-panel.tsx)（与仓库 playground 共用的正式组件；读取了 Appearance / Radius / Scaling 区域） | 主题属性直接绑定 context；圆角选项展示真实角部轮廓，Scaling 用对应字体大小的实字样；有限选项用 radio 及选中状态。不是逐项长说明 | 保留现有 shell 的风格与模式 authority；FoundationsModule 和检查器共用无状态 TokenVisual。圆角用真实 border-radius、直角基线与派生减量；字体用实际 font-family。没有引入另一套 Radix Theme Provider。 |
| [Spectrum Design tokens](https://spectrum.adobe.com/page/design-tokens/) 和 [Spacing](https://spectrum.adobe.com/page/spacing/)（读取正文及示例） | token 应表达用途；semantic 是主要消费层，alias 保存关系。Spacing 区分容器内部与组件之间，距离表达亲疏与结构 | 展示按颜色、间距、尺寸、描边、圆角、字体组织；padding/gap 用容器与内容的真实关系呈现。Tailwind 输出别名集中收纳，完整索引保留来源和引用。没有把 Spectrum 的命名或数值复制成新生产 token。 |
| [Chrome DevTools MetricsSidebarPane 源码](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/panels/elements/MetricsSidebarPane.ts)（读取 boxes、content width/height、onStartEditing 与 in-place editor 处理） | content / padding / border / margin 用层次图表达；显示 computed dimensions，具体字段触发编辑。border-box 的内容尺寸会扣除 padding/border，不能仅把声明值当最终几何 | 使用真实 CSS 属性和 ResizeObserver 观察引用变化；小尺度 1:1，超容器长度显示缩放比和像素刻度。点击样本定位统一检查器。任意网页 CSS 检查器、浏览器协议与 DevTools 的通用编辑器不属于本工具范围。 |

Chrome 的 box-model 文档地址本轮网络超时，采用其公开实现源码验证上述行为，没有把未读文档当证据。Radix 原始 CDN 地址连接重置，实际通过 GitHub contents API 读取同路径源码；Spectrum 正式页面可读取。已有 React、ResizeObserver、CSS 和本项目样式体系足够完成这一层；不为这些样本安装一个设计系统框架。

字号当前不是这99个受管 token 的一部分。画布呈现真正的 Tailwind text-xs 到 text-3xl 与本地可改样文，标明「本地预览」，不伪造可存入草稿的字号变量。动效由 shell 的正式来源样本处理，未扩大本模块协议。
