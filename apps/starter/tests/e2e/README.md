# 浏览器用户旅程

由根 [E2E 配置](../../../../vitest.e2e.config.ts)发现 Vitest 场景，使用 Playwright 操作构建后的本地 Worker 预览。全局 setup 薄入口复用[共享生命周期](../../../../tests/e2e/README.md)，准备本地数据、构建并管理预览。

| 文件族 | 职责 |
| --- | --- |
| [global-setup.ts](global-setup.ts)、[e2e-environment.mjs](e2e-environment.mjs)、`e2e-environment.d.mts` | canonical 生命周期的 selected-app 薄重导出 |
| [seed-fixtures.ts](seed-fixtures.ts)、`local-wrangler-state.ts` | 本地 D1 fixture 与 Wrangler 状态位置 |
| [auth-helpers.ts](auth-helpers.ts)、`team-helpers.ts`、`app-frame.ts` | 共享登录、团队及应用导航操作 |
| [browser-response.ts](browser-response.ts)、[browser-response.test.ts](browser-response.test.ts) | 响应实际 EOF 与网络终态的关联；压缩分流、截断、取消与截止时间反例 |
| [public-site.test.ts](public-site.test.ts)、`landing.test.ts`、`blog.test.ts`、`docs.test.ts`、`seo.test.ts`、`i18n.test.ts`、`cache-headers.test.ts`、`browser-asset-cache*.test.ts` | 公开站点、语言、SEO 与缓存路径 |
| [accessibility.test.ts](accessibility.test.ts) | 公开、认证、dashboard 与后台代表状态的 axe、键盘、焦点与横向溢出门槛 |
| [auth.test.ts](auth.test.ts)、`auth-*.test.ts`、`account-suspension.test.ts`、`personal-workspaces.test.ts`、`teams.test.ts`、`team-invitations.test.ts` | 身份、会话和工作区旅程 |
| [admin-console.test.ts](admin-console.test.ts)、`admin-*.test.ts`、`api-key-management.test.ts`、`billing-*.test.ts`、`database-*.test.ts` | 员工控制台、凭据、计费及数据工具 |
| [cms-workflows.test.ts](cms-workflows.test.ts)、`cms-*.test.ts`、`content-capability.test.ts` 与 CMS fixture | 内容工作区、媒体和公开读取 |
| [communications.test.ts](communications.test.ts)、`email-inbound-states.test.ts`、`feedback-flow.test.ts` | 通信与反馈 |
| [promotion-workflows.test.ts](promotion-workflows.test.ts) 与 `promotion-*` helpers | 营销客户/运营旅程、Sandbox 输入与证据 |
| [promotion-sandbox-submit.ts](promotion-sandbox-submit.ts)、[promotion-sandbox-rpc.ts](promotion-sandbox-rpc.ts)、[promotion-sandbox-rpc.test.ts](promotion-sandbox-rpc.test.ts) | 单次原生 Checkout RPC 的请求键、正文消费、网络终态与实际页面结果；本地 HTTP 反例不访问 Stripe |
| [billing-checkout-recovery.test.ts](billing-checkout-recovery.test.ts)、`billing-checkout-recovery-*.case.ts` 与 helpers | 普通恢复场景及显式执行器选择的 bootstrap/Sandbox case |

普通发现只包含 `*.test.ts`；真实 Stripe case 由[Sandbox 工具](../../../../packages/tooling/src/promotion/stripe-sandbox/README.md)显式编排。启动与支持边界见[测试说明](../../../../docs/development/testing.md)。

[standalone-dev.case.ts](standalone-dev.case.ts)由[独立 Vite 配置](../../../../vitest.standalone.config.ts)单独选择，穿过真实开发宿主/D1 和两套 Vite 入口验证登录/登出、Admin、语言/深链、Origin 与 HMR；其[隔离生命周期](../../../../tests/e2e/standalone/README.md)不重置日常开发数据，不由普通生产发现隐式启动。

Checkout 证据从 canonical billing contract、浏览器 RPC 路径与同一原生 serializer 推导。适配器在点击前监听原客户端的 `text()`／`json()` 完成及对应请求的独立网络终态，不复制或消费响应、不重放请求，也不生成新的请求键。只有结果 schema 与实际 Checkout 跳转或原表单反馈一致、且请求和读取均恰好一次时才接受；D1、原 admission、provider 账户／test 模式和金额证据仍由原 Sandbox 旅程断言。纯协议与拒绝反例见[工具单测](../../../../packages/tooling/src/commands/sandbox-checkout-evidence.test.ts)。

需要聚焦时可将文件路径传给 E2E 命令，例如 CI 使用 `pnpm run test:e2e apps/starter/tests/e2e/promotion-workflows.test.ts --fileParallelism=false --maxWorkers=1`。路径过滤仍经过 `global-setup.ts`，会准备同一隔离 Worker/D1 和构建输入。

多个相关文件可放在同一次命令中，共用一个预览实例。后续命令自动校验并复用未变化的构建；仅修改测试、Vitest 配置或工程文档不会重建产品。产品源码、内容、依赖、构建配置和环境变化仍使缓存失效，缺产物、生成或构建失败、构建期间输入变化均不能被当作 fresh。生成规范化与复用边界见[测试说明](../../../../docs/development/testing.md)；对应反例由[环境单测](../../../../packages/tooling/src/commands/e2e-environment.test.mjs)覆盖。每次调用仍重置本地 D1，并创建新的预览进程与浏览器会话。

`clickHydratedLocator` 与 `fillHydratedField` 的失败快照绑定目标 locator 所属页面。独立 `BrowserContext` 的 URL、文档状态和 hydration 信息不能从共享 app-frame 页面推断；其网络/错误捕获缺口会明确标出。无浏览器的归属回归见 [e2e-app-frame.test.mjs](../../../../packages/tooling/src/commands/e2e-app-frame.test.mjs)。

账单首次列表导航以目标筛选字段可见作为开始输入的条件，沿用该流程10秒页面等待；URL到达不表示Admin模块与列表已挂载。字段开始交互后仍使用共享5秒输入/React接管合同，搜索、失回包原命令重放和持久化断言保持不变。这项阶段修正不构成性能验收。

原 app-frame 的有界网络/错误记录保留响应 x-request-id、有限 app_* Server-Timing 和浏览器 fault 的phase/允许代码位置，不读取响应体、不发观测请求。原 Billing History 旅程保留真实登录、业务/拒权断言和预算；共享原生生命周期仍拥有构建、独立D1、14310及cleanup。setup失败须单列，不能当目标RPC失败；诊断能力与native500修复分别接收。

`accessibility.test.ts` 随正常 `pnpm run test:e2e` 发现；每个启用语言在 390 与 1440 像素宽度下操作真实页面，文案和路由来自目录与 locale helpers。测试使用独立的用户/管理员会话，并在明确的页面和交互就绪条件后调用[共享 axe 工具](../../../../tools/accessibility/axe.ts)，扫描完整文档的 WCAG 2 / 2.1 A、AA 规则，不屏蔽节点或规则。

| 代表界面 | 状态与独立断言 |
| --- | --- |
| Landing | 初始页面、展开 FAQ；Space/Enter 切换及焦点保持 |
| 登录 | 命名的邮箱/密码输入、密码验证错误；Tab 顺序、Enter 提交、错误关联与焦点 |
| Dashboard | 首页、账户菜单，手机侧栏；Escape 关闭与账户入口焦点恢复、键盘重新打开 |
| 后台 | 用户列表、手机导航、创建内部 API key 弹窗；焦点进入弹窗、Tab 保持在弹窗、Escape 恢复入口焦点；不创建凭据。创建被禁用或不可用时检查提示与禁用入口，跳过弹窗操作 |

每个扫描状态另检查文档横向溢出；axe 的 incomplete 结果以人工复核证据输出。覆盖当前固定为浅色 Chromium 代表路径，不代表所有路由、深色主题或辅助技术均已验收。屏幕阅读器、浏览器差异与 incomplete 项仍需人工验证；运行结果与已知限制记录在[页面任务](../../../../.controller/engineering-governance/tasks/ui-accessibility-pages.md)。
