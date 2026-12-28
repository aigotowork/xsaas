---
schema: document
description: 组件 Storybook 的设计目的、范围、编写方法与验收边界
---

# 组件场景设计

Storybook 帮助产品扩展者理解真实组件的用途、输入、状态和交互，并在不启动整套业务系统时复现问题。场景应回答“谁在什么条件下使用它、会看到什么、能完成什么操作”。有一个可渲染画面，只能证明该画面在这组输入下可渲染。

组件归属遵循[组件结构](component-structure.md)；宿主、命令、现有覆盖与环境限制由 [Storybook 入口](../../tools/storybook/README.md)维护。这里拥有设计方法，避免每个组件重复定义一套质量标准。

## 选择覆盖对象

| 对象 | 设计要求 | 当前静态规则 |
| --- | --- | --- |
| `packages/saas-client/src/components` 的公共组合、设计系统基础组件 | 提供用途和有意义的状态；可在一个组合场景中展示多个真实组件 | 缺少关联时 warning |
| 页面 `_components` 中的表单、对话框、业务区块、编辑器等独立 UI | 从该组件负责的场景和输入设计；fixture 表达业务条件，真实服务留在边界外 | 缺少关联时 warning，不因只服务一页而免除 |
| `page`、`layout` 等框架入口及 `_layouts` | 用真实应用验证路由、权限、数据装配和页面流程；有展示价值时可自愿补场景 | 不强制 Storybook |
| document 壳、纯 children Provider、无可展示 UI 的运行时逻辑 | 验证提供者契约、挂载和副作用；Provider 内真正的界面另按组件处理 | 非展示装配不要求 story |
| 只等待服务数据并将展示委托给现有组件的服务端装配 | 用所属 unit/integration 验证数据、失败和委托；真实展示组件保留状态与交互场景 | 仅识别显式 `server-only`、实际 await、所有返回均为无 children 的已导入组件，或仅包含这些组件的平铺 fragment；没有嵌套函数、循环或事件处理属性 |
| 没有自身 UI 的静态服务端 Suspense 边界 | 验证真实数据读取与被委托组件；不为边界复制一份展示 | 仅识别显式 `server-only`、无参数的同步函数，函数体仅返回从 React 具名导入的 Suspense；唯一属性为 `fallback={null}`，唯一子组件来自 import、无 children 或事件，属性仅为 JSX 字符串字面量或布尔简写 |

不按文件数量分配场景：Button、Input 可以在 Dialog 表单场景中一起展示。组合要直接使用生产组件，不另写一套看起来相同的预览实现。纯静态组件不机械补空 fixture、空 `play` 或单独的文档文件。

服务端装配的识别只说明展示结构被委托，不证明数据可序列化、读取/权限/副作用正确。平铺 fragment 可组合 JSON-LD 和真实列表展示，但其中不含自身的文字、表达式、HTML、嵌套 fragment 或内嵌 JSX。`async` 或 `server-only` 本身不是豁免：直接编写 HTML、组合嵌套组件、循环渲染和内嵌 JSX 的服务端组件仍要求真实场景。不能新增标记、把界面移到私有 helper 或删除导出来绕过要求。

静态 Suspense 边界只隔离服务端等待，没有独立展示契约；实际子组件继续接受同样的场景检查。带可见或无法静态确认的 fallback、自身标题/结构、多个子组件、回调、动态属性或额外语句的边界不在此识别范围，仍按真实组合设计场景。

## 从使用场景推导状态

先查真实调用方和 props，确定组件负责的展示与操作。列出会改变用户判断或可执行操作的输入状态，再选代表性场景：默认、空数据、加载、可恢复错误、校验失败、禁用、权限受限等。只选择组件实际支持的状态；可编辑表单需要错误和成功反馈，静态 Badge 不需要编造加载流程。

每个场景应说明前置条件、预期结果与边界。数据来自所属 schema、配置或共享 fixture；不要把品牌、域名、默认语言文案写死。异步响应、时间和随机值需要可重复的输入；把网络、认证、存储、剪贴板等外部效果控制在明确的适配边界，说明替身与真实行为的差异。不要为了能预览而把业务规则搬进 story，或让 story 执行真实付费、邮件、删除及部署。

把可控回调的成功、失败及一次性响应序列配置在场景 `beforeEach`，使用 `mocked(args.callback)` 或所属 Action spy，遵循[宿主替身约定](../../tools/storybook/mocks/README.md)。当前原生 Storybook loader 会在 `beforeEach` 前恢复 mock；仅在模块初始化的 `fn().mockResolvedValue(...)` 或 `mockRejectedValue(...)` 配置可能被清空。断言调用次数不能证明返回值或异常分支正确：用真实交互结果区分成功关闭、明确失败与拒绝；不同分支显示相同错误时，再核对原生 mock 的调用结果，不通过修改产品逻辑或延长等待掩盖 fixture 失效。

## 编写和组织

使用现有 CSF 与类型：`Meta`、`StoryObj` 从 `@storybook/nextjs-vite` 导入，元信息用 `satisfies Meta<typeof Component>`。`component` 指向真实主体，组合的其他主体可放 `subcomponents`。`args` 表达正常输入，`argTypes` 只暴露有意义的可调项；必需的上下文和限制放进文档说明。

在组件旁放 `*.stories.tsx`，或由同一组件拥有者的 `scenarios/` 承载组合。可复用 `.fixture`、`.preview` 辅助文件，但它们本身不会注册 Storybook 场景。静态规则目前识别同一拥有者内的直接运行时 import，包括 `@/`；类型 import、注释和其他拥有者的 story 不算关联。该关联按源码文件检查，不能证明文件中每个导出都已覆盖，也不能证明 import 的组件实际被渲染。

参考已有实现：[账户设置 Dialog 表单组合](../../packages/saas-client/src/features/settings/settings-dialog.stories.tsx)、[菜单键盘场景](../../packages/ui/src/components/overlays/dropdown-menu.stories.tsx)、[首页区块场景](<../../apps/starter/host/src/app/[locale]/(marketing)/_components/landing/scenarios/landing.stories.tsx>)。官方 [CSF](https://storybook.js.org/docs/api/csf) 和 [交互测试](https://storybook.js.org/docs/writing-tests/interaction-testing)解释原生 API；本仓库的接入方式以宿主和这些实现为准。

## 交互、主题与可访问性

有交互承诺时，用 `play` 驱动用户操作并断言可观察结果。优先使用 role、可访问名称和键盘操作；不要只查询一个 CSS class 或把“未抛异常”当作操作成功。弹窗验证打开、焦点、关闭和返回；错误态验证错误关联与可恢复操作。Portals 使用其真实 DOM 宿主，避免只查 canvas 而漏掉弹出内容。

交互调用遵循当前工具的原生类型。[Testing Library 的角色查询](https://testing-library.com/docs/queries/byrole/)以 `name` 字符串匹配完整可访问名称，没有文本查询的 `exact` 选项；不要混用 Playwright 或其他查询 API 的参数。新增可复用写法前先核对已安装声明，避免把同一接口错误复制到各领域场景。禁用控件用禁用状态、键盘跳过和零额外 Action 调用验证，不强制点击或关闭指针检查。

等待条件对应正在验证的用户可见变化：DOM 已挂载不等于可见，回调已调用不等于结果已提交，弹窗关闭不等于焦点已返回。文字对比度需要等待其所属提示的真实显隐过渡，而非要求整个 canvas 的所有动画停止；按钮波纹或持续动画不应成为无关场景的完成条件。先核对真实节点、动画归属和最终状态，保留默认预算及原生 a11y，不用固定延迟、扩大超时或关闭动画代替诊断。

复用宿主提供的国际化、明暗主题与公共样式，避免再建独立 provider/token 系统。内容和排版相关场景选择启用 locale、长文案、明暗及窄屏的代表性条件；不要求每个原子组件机械展开所有条件的笛卡尔积。

宿主原生 a11y addon 在 `play` 后检查，保留现有 error 门控。不要关闭规则、添加内容排除或把失败状态在受检前移除来消除告警。自动扫描的 `incomplete` 留待人工复核；键盘、视觉判断和屏幕阅读器体验各有自己的证据，不能相互替代。

## 修复与验收

先读取 lint 指向的原则，再判断是缺少场景、已有场景关联没被识别，还是检查范围错误。缺失时补真实场景；已有覆盖时修正关联；规则误报时用正反例修正规则。不要删 export、改目录、只添加 import/空 story 或关闭规则来制造通过。

日常只运行受影响组件、story 和相邻测试。Storybook 浏览器配置已有桌面与窄屏项目，按[测试说明](../development/testing.md)选定 story；页面、认证、真实 Worker/RSC 和业务持久化仍由对应 integration/E2E 证明。构建成功证明宿主能生成产物，不证明 `play`、a11y 或页面流程通过。

交接时记录实际场景、命令和结果，以及未覆盖的状态与替身边界。静态 warning 仅提示可发现性缺口；它不等于组件缺陷，也不等于质量验收完成。
