---
schema: document
description: Shared design system roles and adoption boundaries
---

# Shared design system roles and adoption boundaries

> [Module entry](../../packages/ui/src/README.md) · [Domain guidance](README.md)

设计系统定义共享视觉语义与实现方式：用一致的表面、文字、操作层级和空间节奏帮助用户理解界面。它不是颜色变量或组件的无序集合。业务流程、状态模型和业务布局由各自领域维护。

模板首页、工作台、账户设置的体验诊断与新视觉方向见[产品体验设计](product-experience.md)。其中色样、布局与交互样稿是后续改版方案；当前生产支持和验证记录在其交付 Task，不以样稿替代真实服务。

关于 AI 如何理解并延续这套设计，见[设计风格一致性讨论稿](../../packages/ui/src/.sketches/discussions/ai-design-consistency.md)：从设计判断、可复用实现和 Agent 使用方式分析体系，尚不是新增的生效规范。

```text
tokens/       基础尺度、语义角色、构建期断点与说明
themes/       同一语义角色的风格包；风格与 light/dark 独立
styles/       全局渲染规则、公共类和显式内容阅读样式
adapters/     Tailwind 输出及按需加载的 TipTap 资源
assets/       语义素材契约、资源目录与解析（独立 owner）
components/   按用途分类的通用基础组件；生成式使用索引
editor/       通用 TipTap 控件、节点、图标、扩展与编辑工具
index.css     浏览器公共入口，不加载后台/编辑器专属资源
```

应用通过 `apps/starter/host/src/app/globals.css` 导入 [index.css](../../packages/ui/src/index.css)。基础组件位于 `components/`，Logo 继续使用 `apps/starter/config/constants/logo.ts`；不复制实现。新样式先查 [token 分类](../../packages/ui/src/tokens/README.md)、[公共类](../../packages/ui/src/styles/README.md) 和 [主题协议](../../packages/ui/src/themes/README.md)。[素材目录](../../packages/ui/src/assets/README.md) 具有独立消费接口。

视觉选择：默认保留产品现有 stone 中性色与营销 amber 信号；muted 文字略微加深以达到 4.5:1 对比度。内容表面、主要动作和危险动作分工明确。原生字体避免外部字体加载。四分之一 rem 的间距节奏支持常规工具类；管理页面使用内容宽度上限和紧凑边距，工作台的具体空间分配仍由业务 Layout 决定。Ocean 是验证可替换配色的 CSS 参考主题，不代表 Ant Design 与素材已完成统一换肤。

数值归属：基础尺度 → 语义角色 → 组件/公共类。颜色、间距、尺寸、圆角、时长等设计值在 token 定义处维护，使用处只引用变量。局部尺寸用所属组件的 `*.tokens.css/scss`，不要为一个页面创建全局 token，也不要用 `--value-12` 代替用途命名。`0`、填满容器的 `100%`、单轨 `1fr` 等结构值可以直接写；“不是零”不等于 magic number。

样式类表达角色和状态，流程与组装层消费命名组件。不要新增静态内联样式或任意值工具类。CSS 变量控制运行时值；Sass 常量负责媒体查询等构建期条件，二者不能混用。动态测量、用户输入颜色、Satori/邮件渲染需要明确适配边界，不能靠全面关闭规则解决。

`pnpm run lint` 包含 Oxlint 的新增内联样式门控和 `lint:styles`。已迁移的 CSS 基础层（tokens/themes/styles/adapters）中设计字面值是错误，现存组件和业务 CSS 是迁移提示，移动组件目录不会自动扩大严格范围；[规则与债务边界](../../tools/lint/oxlint/design-system/README.md) 明确目前没有覆盖的模式。执行过的行为、可访问性和几何断言是常规测试证据；自动检查通过后不要求 AI 逐张读图。需判断信息架构、风格、文本或 UX 取舍时，先按 [UI 读图与设计评审](visual-review.md)明确原则与本批问题，再读图并记录差异、用户影响和决定。

单一设计系统 Storybook 应消费这些权威实现，并用总览/preview 平铺状态；业务 Storybook 的旅程由其 owner 构建。[独立工作台](../../tools/design-system-workbench/README.md)也消费同一入口，支持本地预览与离线 HTML。迁移记录与验证保存在 [.controller/css-design-system](../../.controller/css-design-system/task.md)。

组件索引由目录 .xmeta.yaml、export @aiusage 和 TypeScript 签名生成。pnpm design-system:guides 更新；pnpm design-system:guides:check 校验。父层只索引直接子目录；[维护约定](../../tools/design-system/components/README.md) 说明注释、分类和 shadcn 更新方式。
