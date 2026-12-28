# 独立 Vite 开发验收

本入口补充生产 [E2E 生命周期](../README.md)，实际启动显式所选应用的原生 host、client 与 Admin 开发命令。它不以源码闭包、静态页面或 API 替身作为独立开发通过证据。

| 文件 | 职责 |
| --- | --- |
| [environment.mjs](environment.mjs)、[类型](environment.d.mts) | 原生配置的隔离投影、真实迁移/seed、固定应用端口与进程清理 |
| [global-setup.ts](global-setup.ts) | 启动、通过 Vitest 提供运行信息、失败与 teardown 回收 |
| [专用配置](../../../vitest.standalone.config.ts) | 串行发现所选应用的独立开发 case；普通生产 E2E 不隐式启动开发服务 |
| [hmr-probe.mjs](hmr-probe.mjs) | 生成只属于本次临时目录的原生 Vite 自接受模块 |
| [浏览器场景](../../../apps/starter/tests/e2e/standalone-dev.case.ts) | 真实登录/登出、两套 Vite 入口、语言与深链刷新、Admin HTTP 与权限、恶意 Origin 和 HMR |

端口来自原生 `ApplicationContext`，先检查空闲再准备数据，不使用随机端口绕开真实代理。状态仅位于 `apps/<app>/.cache/standalone/<run>/`；原有 `.cache/cloudflare`、生产 E2E 状态、宿主 `.dev.vars` 和源码均不重置或修改。临时 Wrangler 配置保留实际 Worker 实现、绑定与迁移，只把路径规范化并提供本地测试环境。共享[宿主开发选择器](../../../packages/tooling/src/build/host-development-runtime.ts)由两应用原生配置消费并拥有开发态的 `XSAAS_DEV_STATE_ROOT` 与 `CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH` 接口及其路径约束。

每次重放原有迁移和 seed，再由真实表单取得原生 cookie。测试保持 Vite 的原有 Host/Origin 代理行为，并从独立浏览器上下文检查匿名、成员和管理员准入。HMR 探针只改本次临时目录内由 Vite 实际加载的独立模块，不改产品实现或替代产品读取。

控制器在生成输入稳定、原生宿主隔离接口就绪且 Chromium 已安装后，通过现有监督器执行：

```sh
node packages/tooling/src/application/run.mjs --app starter -- node scripts/checks/run.mjs 1200 vitest run --config vitest.standalone.config.ts
```

这项验收与生产 E2E 分开调度，使用独占监督窗口。开发启动包含原生依赖预打包和首个请求编译，当前每个服务的就绪观察预算为120秒，仍由整体setup hook预算约束；它不是用户动作或业务性能SLO。原45秒冷启动失败保留，预算修订不算性能修复。readiness 失败在本次 run 目录保留 `<service>-readiness-failure.json`：原生 URL、尝试次数、实际已用/预算时间、最后失败阶段及耗时、最后收到的状态码/响应头、最多 512 字符的响应片段、JSON/原成功条件结果和异常/direct cause 的标量字段。每次响应只消费一次；后续请求超时保留之前的 HTTP 证据。终端抛出可打印的普通 Error，不把原生 DOMException 交给 Vitest 修改。请求、成功条件、单次请求2秒上限和轮询保持原值；业务阶段预算、权限和持久化断言未改。

Starter 场景使用已有30秒导航预算观察跨文档导航完成，以及首次Admin文档从加载模块到首个真实业务响应的完整启动阶段；响应观察器在导航前安装。用户读取、交互、HMR及同文档路由仍使用原8秒预算。退出仍要求目标文档加载完成、独立读取空session，再重新进入私有深链验证拒绝；Admin仍要求原生200、正确Origin、真实成员行和详情。原4通过/2失败保留；阶段预算修订不算冷启动性能修复，不预热或省去业务断言。

启动失败保留本次有界日志，teardown 先关闭所拥有的进程再删除本次数据库和临时配置；诊断、日志和失败浏览器证据保留在该次目录。没有实际执行结果时，源码就绪不能记作验收通过。生产 E2E 的稳定输入指纹包含测试目录外的配置、工具源码和部分 README；这些文件同样必须在生产窗口开始前冻结，不能将本目录之外的编辑推定为独立输入。
