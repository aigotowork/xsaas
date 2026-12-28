# Storybook 宿主

托管共享包和显式所选应用的 MDX/组件 stories，为文档、浏览器场景和静态交付提供同一预览环境。[根命令](../../package.json)兼容入口选择 Starter，原生 context/alias 负责 selected-app 投影；默认发现不缩减 Starter 场景。

| 路径 | 职责 |
| --- | --- |
| [main.ts](main.ts) | 原生故事发现、addons、框架与 Vite alias |
| [preview.tsx](preview.tsx) | 真实语言 catalog、明暗主题、validation/editor/brand/navigation 端口与可选 Admin 环境 |
| [vite.config.ts](vite.config.ts) | 独立浏览器构建，隔离应用 Worker/RSC 插件 |
| [aliases.ts](aliases.ts)、[aliases.test.mjs](aliases.test.mjs) | 精确隔离生成 Actions/browser reads、请求上下文与外部副作用 |
| [story-selection.mjs](story-selection.mjs)、[story-selection.test.mjs](story-selection.test.mjs) | 精确文件校验与原生索引前选择；无选择保持完整发现 |
| [watch.ts](watch.ts)、[watch.test.mjs](watch.test.mjs) | 保留原生 watcher，仅忽略生成的 HCOM integration 副本 |
| [viewports.ts](viewports.ts) | Storybook 原生 viewport 与浏览器项目共用尺寸 |
| [test-setup.ts](test-setup.ts)、[animation-cleanup.ts](animation-cleanup.ts) | a11y 扫描拒绝后仍清理本次原生暂停动画样式 |
| [animation-cleanup.config.ts](animation-cleanup.config.ts)、`*.browser.test.tsx` | addon 清理和已安装 Base UI 焦点补丁的浏览器反例 |
| [mocks/](mocks/README.md) | 类型化 effect spies、拒绝默认值与逐场景重置 |

## 场景环境

共享组件仍归[UI](../../packages/ui/src/README.md)和 feature 拥有者。设计场景先读[组件场景设计](../../docs/engineering-governance/component-stories.md)；本目录负责宿主，不复制组件、领域规则或生产 providers。

Preview 注入所选 catalog、FeatureValidationProvider、EditorMessagesProvider、显式 logo geometry 和 ClientNavigationProvider。导航使用既有 Storybook router spies，refresh 同时失效客户端 reads；Nuqs 使用测试 adapter。需要后台环境时显式设置 `parameters.adminConsole: true`，loader 才加载 canonical `adminScene`，由它创建实际 console/theme、QueryClient、Suspense 和本地 Nuqs 环境。真实 router 场景可提供自己的路由树。

生成 Actions 和 browser reads 在 Vite 遍历生产依赖前精确替换；原生 automock 会保留 imports，不能隔离 Worker/provider 图。`aliases.ts` 只定义纯规则，`main.ts` 传入显式所选 context 实例化；中性 lint 复用同一工厂并传入各自 compiler resolver，导入规则不选择应用。真实组件、表单、hooks、消息和 UI 执行，邮件/支付/OAuth/验证码/数据库 I/O 由[所属替身](mocks/README.md)控制。未配置异步行为明确拒绝，不默认为成功。

## 执行边界

`aliases.test.mjs`、`watch.test.mjs`、`story-selection.test.mjs` 使用原生 `node:test`，由[统一 unit 路由](../../scripts/checks/unit.mjs)或其 `--native` 选择执行，不能交给 Vitest 注册；默认 unit 与 CI 保留独立覆盖。

`pnpm test:storybook` 通过根 [browser 配置](../../vitest.storybook.config.ts)发现完整共享/产品场景。桌面 1440×1000、手机宽度 390×844，每项目最多 2 会话，合计最多 4；单例 20 秒、外层 600 秒保持不变。实际 viewport 从同一声明派生并在渲染前断言，原生 addon 在 `play` 完成后扫描，`a11y.test: "error"` 保持失败门控。

原生 addon 将运行 root 设为 `configDir` 的父目录（当前为 `tools/`），因此根 browser 配置使用绝对路径指定本目录的 `test-setup.ts`。保留 addon 的 root 和全部发现，不让 setup 路径被再次拼成 `tools/tools/storybook/`。

精确文件选择由[检查 runner](../../scripts/checks/README.md)在原生索引前下发，同一个 `tools/storybook` configDir、preview 和 indexer 继续使用。普通名称片段和无参数运行保持完整发现；选择不写项目配置或 `.env`。

`pnpm test:storybook:regressions` 使用同一 setup 组合公开 renderer/addon。故意无效的 fixture 不进入普通 stories；原生 addon 可能改写 test.include，故回归使用有限专用配置。安装后的[Base UI 补丁](../../patches/README.md)另断言真实重定向、无/空处理器和隐藏焦点反例。

Storybook 10.6.5 的 portable story 在扫描前注入暂停动画样式，扫描拒绝会跳过原生清理。[test-setup.ts](test-setup.ts)从公开 helper 采样准确签名，记录既有身份，仅清理本次新增且匹配的节点；原始拒绝、已有同内容节点及生产动画不变。

Vite 会因观察到的任意 tsconfig 改变而清转换缓存。`viteFinal` 仅追加 `.hcom/integrations` 的绝对忽略目录，保留原生字符串/正则/回调/数组、`watch: null` 与其他选项；源码、工具及真实配置仍被观察，HMR 不关闭。

代表场景见[Starter landing](../../apps/starter/host/src/app/[locale]/(marketing)/_components/landing/scenarios/README.md)、[账户设置 Dialog](../../packages/saas-client/src/features/settings/settings-dialog.stories.tsx)、[邮件会话反馈](../../apps/starter/host/src/app/[locale]/_components/runtime/session/email-verification-dialog.stories.tsx)。场景存在不证明浏览器通过；实际结果归 Task。窄屏 Chromium 不等于触摸/Safari/辅助技术验证，axe incomplete 仍需人工判断；不得为迁移排除节点或关闭规则。层次选择见[测试说明](../../docs/development/testing.md)。
