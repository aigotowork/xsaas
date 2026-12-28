# 测试与检查

> [文档地图](../README.md) · [领域入口](README.md)

E2E tests use Vitest with Playwright-driven Chromium pages and run against the production-style local Worker preview.

After cloning the project, install the Playwright Chromium browser once on your machine:

```bash
pnpm exec playwright install chromium
```

This browser binary is not downloaded automatically by `pnpm install`. It is kept outside the repo in Playwright's local browser cache, so you normally only need to run the install command after a fresh machine setup, a new Playwright version, or a cleared Playwright cache.

Run the E2E suite with:

```bash
pnpm run test:e2e
```

E2E 使用显式应用上下文，在所选应用的 `.cache/e2e` 下创建独立 Wrangler/D1 状态，应用其声明的迁移历史与 seed，构建并启动本地 Worker，再以隔离浏览器会话执行真实场景。`apps/<id>/.build/host` 产物与当前构建输入匹配时复用构建；构建和 D1 准备仍保留原有并行与隔离，测试状态不使用开发环境的 `.cache/cloudflare`。

根命令显式选择 starter；其他应用通过 [应用启动器](../../packages/tooling/src/application/README.md)选择。Starter 保留完整共享/产品用例，example 使用 `vitest.application.config.ts`、`vitest.application-integration.config.ts` 和自己的 E2E 场景验证实际选择的内容服务、HTTP 与双入口。空用例选择不能视作通过。

构建复用由[环境入口](../../apps/starter/tests/e2e/e2e-environment.mjs)自动判断，无须手动跳过 build。产品源码、内容（包括自定义内容目录）、构建工具、依赖锁、配置、Node 版本和公开构建环境进入指纹；被 Git 忽略的本地生产环境文件也纳入检查。`tests/`、共置的 `*.test.*`/`*.spec.*`、Vitest 配置、工程文档和 Agent 工作记录变化不触发产品重建。缺少所需客户端/RSC/SSR 产物、指纹缺失或不匹配都会重建。缓存未命中时，先运行现有 i18n、Action 和 Swagger 生成命令，再固定构建输入；构建失败或期间输入变化均不写入可复用指纹，后者直接报错。

同一轮相关浏览器文件应放在一次筛选调用中，例如 `pnpm run test:e2e tests/e2e/promotion-workflows.test.ts tests/e2e/billing-checkout-recovery.test.ts`，共用一次 Worker 启动。后续调用可复用构建，每次仍重置 D1、迁移、seed 并使用新的浏览器会话。不同 Agent 的可变源码、状态目录和端口应隔离；同一目录串行执行检查，避免构建时源码变化。独立目录不能隔离全机 CPU、内存和磁盘压力，应避免同时启动多个重型构建；不要用放宽业务断言或超时代替资源治理。日志区分指纹检查、缓存未命中、输入准备、实际构建和 D1 准备耗时，可据此定位下一次成本。

定向 D1 文件同样可一次传给 `pnpm run test:integration`，复用宿主 Vite/预打包缓存。每个文件仍有独立 Miniflare/workerd 和临时存储；`--maxWorkers=1` 会把这些初始化也串行化。优先使用现有有限并发配置，内存受限时可显式选 `--maxWorkers=2`；根据实际负载取舍，保留原生隔离，不跨运行共享脏 D1。

VS Code Vitest Explorer is configured through `.vscode/settings.json` to use `vitest.e2e.config.ts`. Running an individual E2E test from the editor uses Vitest global setup to create the same isolated Wrangler/D1 state and preview Worker before the selected test starts.

In CI, install Chromium before running the suite:

```bash
pnpm exec playwright install --with-deps chromium
pnpm run test:e2e
```

## 编译与运行时错误的拦截边界

| 层级 | 能验证什么 | 不能代替什么 |
| --- | --- | --- |
| lint / typecheck | 类型、静态规则和已声明的模块边界 | 模块顶层执行、实际数据与请求生命周期 |
| Vinext build | 可静态解析的 import / 字面量 `import()`、产物及 RSC / 客户端引用图 | 执行每个动态页面、懒加载分支、外部服务和流式导航 |
| 构建产物 E2E | 本地 workerd 下的真实 HTML、hydration、交互、导航和请求终态 | 线上密钥、远端绑定、网络与实际配额的部署验证 |

懒加载延后执行，不会让明确的模块路径跳过打包解析；运行时拼接路径、显式 external 或 `@vite-ignore` 不具备相同的构建保证。不要为了检查懒加载而把所有模块提前执行，这会破坏 Worker 的启动边界。数据投影应在所属模块用真实接收方 schema 做定向契约回归，例如 [API 代码页事实测试](../../packages/saas-server/src/modules/content/sources/code.test.ts)，不能仅断言生产者返回了一个对象。

页面验收同时检查预期内容和交互、`pageerror` / `console.error`、实际读流完成与匹配请求的网络终态，并设置截止时间。HTTP 200、页面可见或 URL 提交均不能代替完整响应。`Response.finished()` 不是唯一终态来源，部分版本在失败路径可能保持 pending。生产 Link 可能复用预取响应，观察器应在触发相关加载前安装，并区分预取与实际导航。

Chromium 156 在 **gzip 响应经 `ReadableStream.tee()` 分流**时，可能已经完整交付 body，却通过 DevTools 报 `net::ERR_ABORTED`；无框架、无 Service Worker 的小 HTTP fixture 也能复现。Vinext 将 RSC 分给 React 解码和导航缓存，具备这个特征，不能因此归咎某个页面的模块或放宽所有取消。[响应观测器](../../apps/starter/tests/e2e/browser-response.ts)不增加读流，只记录原有消费者的完整 `arrayBuffer()` 结果及分流身份：仅同一 URL 唯一匹配、实际 EOF 成功时，才接收该项网络事件差异，并保留原终态、字节数和耗时。未知/歧义身份、真实读流失败和超时仍拒绝；HTML 继续要求正常网络结束。[独立浏览器反例](../../apps/starter/tests/e2e/browser-response.test.ts)覆盖完整响应、真实截断、主动取消和永不结束的响应，[API 文档场景](../../apps/starter/tests/e2e/docs.test.ts)再验证真实构建产物的导航、筛选和回退。此处理不解释旧的 workerd hung / 首屏截断；那类错误仍须按原请求的首个失败阶段归因。

## 按变更选择检查

问题反复或长期未收敛时，先按[系统与契约排查](systematic-troubleshooting.md)质疑目标与既有设计，再检查职责、流程和测试装配；任务和测试预期也可能有误，不能为让断言通过而扭曲业务规则。明确下一次执行要排除的原因，再选择必要检查。

[检查阶段与归属](../../AGENTS.md#check-scope-and-ownership)是唯一规则入口，命令以 [package.json](../../package.json)为准。**日常任务默认定向验证；只有最终集成负责人或 CI 运行全量矩阵。** 小任务完成、子 Agent 交付、提交或最终回复都不是最终集成，不触发整仓检查。

治理原则在每次修改时都适用，检查规模按工作阶段选择。

| 场景 | 日常任务应执行 | 全量接收方 |
| --- | --- | --- |
| 修改模块或修复缺陷 | 一次 `pnpm check:changed --file PATH --file TEST_PATH` 汇总本人实现和真实受影响的既有或新增 unit 文件 | 最终集成负责人 |
| 修改用户流程、路由、认证或数据库行为 | 显式选择受影响的 E2E、Storybook 或 integration 文件/场景，保留真实宿主、隔离和断言 | 最终集成负责人 |
| 组合改动已经稳定，进入最终集成或 CI | 按根 AGENTS 的变更矩阵运行全量 lint/typecheck/unit，以及适用的 Vinext、构建、integration/E2E 和 Fallow | 指定的一个集成负责人或 CI |

共享目录用重复 `--file` 指定本人范围，避免把其他 Agent 的改动纳入本次任务。`check:changed` 的 `unit:targeted` 阶段在原工作树复用现有依赖，受机器池独占和工作树锁监督。同一批实现和测试合为一次调用，已经覆盖的同一输入不再另跑 `test:unit`；只需要指定unit文件时可以直接选择`pnpm test:unit PATH`。

两条路径都读取当前工作树，不提供源码快照隔离，须协调其他Agent在执行期间保持相关输入稳定，不能同时安装/修改依赖或生成覆盖共享输入。并行unit只隔离各自工具cache/temp；写共享文件、数据库或端口的测试需要自己的fixture或独占执行，不能把“两套运行状态”当作全部副作用隔离。

`--typed` 加载类型图、`--related` 遍历反向测试依赖，只在实际需要这部分覆盖时使用，不作为每次小改动的默认选项。受影响范围不限于新写的测试，也包括已有消费者回归；无法局部证明的全局影响在交接中说明，由集成负责人接收。

```sh
pnpm check:changed --file packages/saas-server/src/contracts/action-error.ts --file packages/saas-server/src/contracts/action-error.test.ts
pnpm run test:e2e tests/e2e/promotion-workflows.test.ts
```

以上按实际变更选择，不代表每项任务都需要两条命令。通过的未变输入保留结果，只重跑失败或新增受影响范围；E2E 自带的构建无需再单独重复。执行入口会在最外层输出简短范围 hint，提醒定向任务与最终集成的区别；hint 不修改原生选择、退出码或 CI 约束。争用交给[检查入口](../../scripts/checks/README.md)排队，不绕过监督器另开大检查。PR 和 main push 的 GitHub 检查保持全量，部署仅在 main push 全部通过后发生。

`pnpm test:unit`直接使用当前源码和已安装依赖，不复制源码、不重建整套`node_modules`。每run只创建独立cache/temp，Vitest原生cacheDir和临时文件环境指向该目录，结束回收所属进程及这些运行状态。旧模式完整离线安装/递归删除整套依赖的[历史实测](../../.controller/engineering-governance/tasks/check-environments.md)不再是正常执行步骤，不应把其数分钟开销视作单测固有成本，也不预先承诺简化后的耗时。

该入口使用[检查环境池](../../scripts/checks/README.md#执行与恢复)：同一用户/机器固定两个名额，unit各占一个、单次最多两个workers/编译线程且保留更低请求；其他受监督门控独占并保留原工作树锁。内存不足时保守串行。默认FIFO有界等待，排队不创建运行状态；排队取消、退出75与准备失败不代表断言通过。运行deadline保留，等待有独立1800秒上限。顶层unit虽可同树并行，仍拥有自己的deadline、信号和进程组清理，不借nested身份绕过监督。CLI、回执和恢复见入口；[提案](../../.controller/engineering-governance/proposal-test-environments.md)拥有简化取舍，[实施任务](../../.controller/engineering-governance/tasks/check-environments.md)记录实际接收及未验证边界。

E2E 自己构建应用并启动隔离本地环境，不必再单独 build。不要为了验证可逆的文案改动增加镜像实现的测试。初始化工作台的宿主覆盖在 `packages/tooling/src/setup/tests/ui.test.mjs`；`pnpm run test:setup-ui` 使用真实独立 Vite 前端、临时 `.env` 和受控执行器，避免操作真实云账户。

## UI 可访问性与读图的边界

A11Y 是 UI 测试的必要门槛。axe 应集成在正常的 UI 测试路径中，使违规导致测试失败；检查目标界面的实际状态，包括打开弹层、表单错误及交互后的结果。键盘、焦点恢复、名称与角色、状态反馈仍需独立断言，不能只靠一次 axe 扫描。可测的溢出、遮挡和操作可达性优先用 DOM、AX 与几何断言验证。

| 检查层 | 当前入口与边界 |
| --- | --- |
| 组件 A11Y | `pnpm run test:storybook` 使用[原生 addon](../../tools/storybook/README.md)在 `play` 后扫描；桌面与手机各执行首页、FAQ、复制/失败反馈，以及真实 Dialog 表单错误和 DropdownMenu 键盘选择的明暗状态。`a11y.test: "error"` 拦截违规；覆盖限于这些代表性组件 |
| 页面和跨步骤流程 | `pnpm run test:e2e` 自动发现 [accessibility.test.ts](../../apps/starter/tests/e2e/accessibility.test.ts)，在真实 Worker 中验证公开首页/展开 FAQ、登录/错误、用户区账户菜单、管理导航/创建凭据弹窗；语言来自启用配置，宽度为 390 与 1440。包含键盘、焦点、错误关联和溢出；其余页面需在所属测试补齐，不能用 Storybook 替代 |
| 独立初始化向导 | `pnpm run test:setup-ui` 执行[独立浏览器套件](../../apps/starter/tests/setup-ui/README.md)；三语言、桌面/手机、明暗、普通/减少动效、表单校验、嵌套设置与敏感值查看、教程返回保留草稿、保存使计划失效、报告切换语言和受控执行。浏览器未捕获错误会失败；与主应用构建、D1 和云账户解耦 |

页面和向导使用同一[全页 axe 工具](../../tools/accessibility/README.md)，不添加内容排除或关闭规则，保留宿主 CSP。套件包含故意无名称按钮的反例，证明违规会使断言失败。CI 在既有 Storybook 浏览器任务运行向导检查，并由 E2E 任务执行页面场景；每次变更仍需保留实际结果，不能把命令接线等同于通过。

axe 的 `incomplete` 单独输出规则与节点，需要人工复核；共享工具还返回完整失败摘要。当前组件覆盖中，焦点守卫、弹出菜单 ID 关系及渐变/重叠背景文字存在这类结果，详见[组件范围](../../tools/storybook/README.md)。键盘断言能证明对应操作，不能把未计算出的对比度或辅助技术行为记为通过。执行结果与剩余问题见[集成任务](../../.controller/engineering-governance/tasks/ui-accessibility.md)。

失败先修复并复测；缺少目标状态的检查记为“未验证”，不进入设计验收。测试工具自动保存的截图不需要由 Agent 逐张读取。自动化通过后，仍有信息架构、结构、样式、文本或 UX 取舍要判断时，才按 [UI 读图与设计评审](visual-review.md)先声明问题，再读取最少必要图片并记录设计分析。axe 通过不代表完整无障碍合规，截图也不能替代所需的辅助技术验证。
