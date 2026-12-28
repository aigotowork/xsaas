# Check execution

`scripts/checks/` 负责检查范围、阶段顺序和进程生命周期；[lint 实现](../../tools/lint/README.md)拥有规则与诊断，[工程治理](../../docs/engineering-governance/README.md)拥有规则语义。根配置保留原生工具的默认发现位置，领域生成器保留在所属模块。

## 应用与范围

[unit-plan.mjs](unit-plan.mjs)只按显式发现结果选择 Vitest/Node 阶段；[unit.mjs](unit.mjs)保留原生文件发现和监督调用。配置输入提供者读取同一个计划，不运行测试。

[原生应用上下文](../../packages/tooling/src/application/context.mjs)是目标、路径、端口、生成物和输出位置的唯一来源。[application.mjs](application.mjs)仅适配测试发现；不维护应用清单。`@xsaas/app/*` 指向显式选中的应用，缺失目标直接失败。根 `pnpm` 兼容命令显式选 `starter`，其他应用必须使用原生 launcher。

配置启动期间需要读取所选应用的构建模块时，使用 [native-import.mjs](native-import.mjs)：它通过 Node `createRequire` 加载私有 [CommonJS 边界](native-import.cjs)，由该模块的异步 `import()` 加载真实包或所选配置的 file URL，launcher 的既有 Node resolver 负责传递输入。Vite 会在调用配置工厂前关闭其临时 runner；留在 ESM helper 内的 `import()` 即使标注 `@vite-ignore` 仍会被绑定到那个已关闭的 runner。`createRequire` 只加载这个小边界，实际 ESM 图保持异步加载。该边界不维护包映射、应用清单或配置替身，运行时 Vite 测试仍使用原有选中应用 aliases。

| 场景 | 入口与实际范围 |
| --- | --- |
| 日常改动 | 一次 `pnpm check:changed --file PATH --file TEST_PATH`；本人文件 lint、受影响目录、选定/共置 unit |
| 类型规则 | 上述命令加 `--typed`；仍加载类型图，不代表完整 typecheck |
| 依赖影响 | 加 `--related`；由原生 Vitest 遍历反向依赖，不作为默认 |
| 定向 unit | `pnpm test:unit TEST_PATH`；按原生注册分派 Vitest/Node，Vitest 分配本 run 的 cache/temp |
| Starter 集成 | 根默认命令保留全部 shared/application 门控；按[根矩阵](../../AGENTS.md#check-scope-and-ownership)执行 |
| 最小消费应用 | 显式 launcher + `vitest.application.config.ts`、`vitest.application-integration.config.ts` 和所选应用 E2E；必须发现真实场景 |

```sh
pnpm check:changed --file packages/saas-client/src/runtime/navigation.tsx --file packages/saas-client/src/runtime/navigation.test.ts
pnpm check:changed --base origin/main
pnpm --silent check:changed --file scripts/checks/changed.mjs --plan
node packages/tooling/src/application/run.mjs --app example -- node scripts/checks/run.mjs --unit 900 vitest run --config vitest.application.config.ts
```

默认仅运行任务影响的文件与场景；完整矩阵由集成负责人或 CI 调度。[测试说明](../../docs/development/testing.md)拥有层次选择。迁移期间的执行限制以[当前控制入口](../../.controller/application-composition/xsaasr-1/AGENTS.md)为准。

[unit.mjs](unit.mjs)让完整默认 unit 顺序执行 Vitest 与原生 Node host 回归；精确/混合文件和名称片段保留各自注册方式。入口消费 `pnpm run test:unit -- FILE` 中的首个 `--`，再把真实文件过滤传给 Vitest，避免分隔符使定向选择展开为全套；不带分隔符的调用也保留。`--native` 仅运行共享 Storybook host 的 Node 用例，空选择失败；相同发现源同时驱动 Vitest 排除与 changed-check 路由。生成 SDK/CLI 的 Node 测试仍属于独立 `test:clients` 门控。

`--base` 默认 HEAD；重命名保留两端，删除保留旧路径。`--plan` 仅输出 JSON，参数或 Git 失败退出 2；实际失败码透传。Git 默认范围可能含其他 Agent 改动，应显式列出本人文件。定向执行仍读取原树，须协调源码、依赖和生成物稳定；不同缓存不隔离端口或数据库副作用。

本地 Oxlint 使用根规则及相同排除，仅关闭需要完整图的未使用导出规则；类型规则由 `--typed` 选择。结构检查读取受影响目录及父目录的全部直属文件，保留全树链接目标。CSS 使用原生 Stylelint；文档、i18n、指引和规则说明仍调用各自原生检查。无相关测试的局部完成不能声称行为通过；配置、契约和装配变化仍需集成门控。

## Storybook

`pnpm test:storybook` 保持共享包与 selected-app 全量发现。所有位置参数都是实际 `.stories.ts(x)` 文件时，[runner](storybook.mjs)在原生索引前通过子进程选择精确文件；目录、名称片段和 `--testNamePattern` 保留完整索引。缺失/重复文件报错，路由括号需 shell 引号保护。

```sh
pnpm test:storybook 'apps/starter/host/src/app/[locale]/_components/runtime/session/email-verification-dialog.stories.tsx' --maxWorkers=1 --no-file-parallelism
pnpm test:storybook packages/saas-client/src/components/confirm-destructive-dialog.stories.tsx packages/saas-client/src/components/copy-to-clipboard-button.stories.tsx --project desktop
```

选择复用同一 [tools/storybook](../../tools/storybook/README.md)宿主、preview、桌面/手机和 a11y 门控，不写 `.env` 或另造配置。入口清除继承的内部选择，避免 CI 被缩窄；精确场景通过不证明完整索引通过。

浏览器测试通过原生显式应用上下文设置子进程的 `NEXT_PUBLIC_SITE_URL=https://<app-id>.storybook.example.test`，替换继承的开发 HTTP 或真实部署来源。这个固定 HTTPS 测试来源供真实组件读取配置，保留 Analytics 的 HTTPS 隐私规则；它不改变 Storybook 的本地 HTTP 监听、端口或网络替身。父进程环境和应用/root/resolver 身份保持不变；非 help 的浏览器运行必须选择应用，help 与参数校验保留原生行为。

## 监督与恢复

`run.mjs [--unit] [--no-wait] [--wait-seconds N] <期限秒数> <命令> [原生参数...]`。池选项位于期限前，其后透传。`--unit` 仅接受 `vitest run`；stderr 输出 owner、耗时和心跳，stdout 保持原生。

```sh
node packages/tooling/src/application/run.mjs --app starter -- node scripts/checks/run.mjs --unit --wait-seconds 60 900 vitest run --config vitest.unit.config.ts scripts/checks/stages.test.mjs
node packages/tooling/src/application/run.mjs --app starter -- node scripts/checks/run.mjs 300 pnpx fallow audit
```

同用户/机器共享 FIFO 两名额：unit 占一，其他门控占二并持工作树锁；低资源时串行。等待最多 1800 秒/32 请求，不建副本或安装依赖；争用/队满/等待超时退出 75。嵌套检查须核验原 owner/token/祖先并复用租约与 deadline。详见[环境实现与恢复](environments/README.md)。

Unit workers/编译线程最多 2，其他门控线程最多 4，integration 保留最多 2 shards × 3 workers。缓存和临时目录只属于本 run，结束不删除源码或依赖。重任务保留原生产物、端口和数据库 fixture；不能绕过池另起环境。

期限沿用原门控：本地改动 180 秒，lint/typecheck 300 秒，integration/build 600 秒，unit 900 秒，E2E 1200 秒。124 表示截止，130/143 表示中断，127 表示启动失败；取消/超时终止进程组，2 秒后升级 SIGKILL。正常结束也回收后代，清理失败仍失败；主动脱离进程组或监督器被 SIGKILL 不受该保证。

Typecheck 先检查所选应用的生成消息与审阅，再对其 `tsconfig.json` 执行严格 `tsrs --build --noEmit`。生成物、输出和依赖被排除；显式 import 仍被跟随。`--force` 请求冷查，`--verbose --extendedDiagnostics` 输出原生阶段。`profile:typecheck --trace` 使用已安装官方编译器及私有缓存，仅供诊断；结果位于 `apps/<app>/.cache/check-performance/`，解释见[性能诊断](../../tools/check-performance/README.md)。

仓库独立维护面由根 solution 引用的 `tsconfig.engineering.json` 编译，`pnpm typecheck:engineering` 经同一监督器和 compiler stage 执行；根 typecheck/verify 与 CI 接收一次该程序。它没有应用 alias 或默认应用，显式 compiler project 不调用应用选择。原 app typecheck 仍为 i18n→本应用 compiler。`stage-plan.mjs` 与应用 `command-plan.mjs` 的纯计划同时服务真实执行与输入分析；发现、启动及错误传递由原调用者持有。

性能入口区分元数据/缓存生命周期、子进程日志/退出码和 compiler/官方 trace 选择；i18n 前置后才编译。trace 汇总失败保留已有编译错误码，原编译成功时才以诊断失败退出。共置 fixture 覆盖所选应用、项目、私有 trace 路径、顺序及非零错误传播；诊断不作门禁通过。

| 文件族 | 职责 |
| --- | --- |
| [stage-plan.mjs](stage-plan.mjs)、[stages.mjs](stages.mjs) | 唯一阶段计划与真实执行；显式区分应用阶段和不继承应用 resolver 的仓库阶段 |
| [native-import.mjs](native-import.mjs)、[native-import.cjs](native-import.cjs) | 临时配置 runner 关闭后，通过 Node 加载真实构建包及其所选应用输入 |
| [changes.mjs](changes.mjs)、[changed.mjs](changed.mjs) | Git NUL 清单、定向计划和共置/相关 unit |
| [governance/](governance/README.md)、[docs/](docs/README.md) | 原生治理检查与工程文档链接 |
| [run.mjs](run.mjs)、[environments/](environments/README.md) | FIFO、deadline、进程组和本 run 资源回收 |
| [profile-typecheck.mjs](profile-typecheck.mjs) | 原生性能证据与可选 trace |

回归与实现共置，覆盖真实子进程、锁、截止、回收、Git、阶段短路、发现和缓存失效。执行证据由所属 Task 保存，文档与生成成功不替代门控结果。
