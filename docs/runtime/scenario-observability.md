# 场景运行与资源诊断

> [运行时](README.md) · [性能体系](performance.md) · [Tracing](tracing.md)

本专题定义“运行一段真实流程，然后解释它用了哪些资源”的工程工具。当前已提供原生 tracing、可执行预算审查、场景录制/只读采集 CLI 与共享报告；独立查看器消费同一原生契约、严格导入和汇总函数。准确接口由 `tools/trace-performance/` 的原生声明拥有，实际支持与限制随实现更新。

从项目根目录运行 `pnpm perf:viewer` 启动本地面板。`pnpm perf:viewer:build` 生成独立的
`dist/scenario-viewer/scenario-viewer.html`，可以直接离线打开，再导入报告 JSON。
查看器只读取本地报告；录制、采集和预算计算由下面的独立入口负责，产物不进入应用 Worker。

## 使用对象和结果

人从一次点击或连续流程进入，看到它触发的浏览器请求、服务端 invocation、操作和 binding spans，再判断重复读取、等待与预算。Agent 读取同一份版本化 JSON，引用相同的步骤、请求、证据状态和预算结果；HTML 是该报告的一种展示，不另算一套数字。

```mermaid
flowchart LR
  Run[场景运行] --> Step[有序交互步骤]
  Step --> Request[浏览器请求及完成状态]
  Request --> Link{可证明的关联}
  Link --> Invocation[原生 Worker invocation]
  Link --> Missing[未关联或未采样请求]
  Invocation --> Span[原生 span 树]
  Span --> Resources[D1 / KV / Fetch 等资源]
  Run --> Report[共享诊断报告 JSON]
  Report --> Viewer[人工查看面板]
  Report --> Agent[Agent 与 CI 审查]
```

## 模型和生命周期

| 对象 | 语义与主要信息 |
| --- | --- |
| 场景定义 | 稳定场景标识、真实入口/用户状态/数据人口、预算和断言；复用既有 Playwright journey，不建立另一个测试 DSL |
| ScenarioRun | 一次执行的标识、版本、开始/结束和完成状态；包含实际执行的步骤与证据覆盖 |
| Interaction | 点击、导航或领域操作的有序边界、时间范围和结果；一个交互可触发多个请求 |
| BrowserRequest | 方法、脱敏路由、RSC/Action/API/asset 类别、浏览器计时、编码/解码大小、缓存来源与完成/失败；无正文/凭据/query |
| RequestLink | 浏览器请求与原生 invocation 的明确匹配证据，或 missing/ambiguous/unavailable 原因；不按接近的时间臆造关联 |
| Invocation | 独立原生根、执行/入口地域、CPU/wall、审查结果和数据完整性；一次流程可包含多个 invocation |
| Span | 父子关系、有限名称/operation、起止、binding 类别与有限数值指标；使用既有原生 telemetry 适配器 |
| ResourceSummary | binding 调用、D1 batch语句、逻辑操作分别计数；SQL、binding、并发区间、后台与响应完成分别报告 |
| Coverage / BudgetResult | 每个需要的请求/人口是否被覆盖、采样/截断/缺字段；pass、violation 与 insufficient 保持既有审查语义 |

浏览器私密记录、原生证据和可分享报告分开。私密证据只保留关联所需的标识与安全字段，写入有界本地文件；原始云返回在内存中投影后才可保存。可分享报告把原生标识替换成报告内别名，去除完整 URL、SQL、日志、认证信息与用户数据。报告导入仍需版本、大小和结构校验。

## 采集与关联

优先围绕已有真实场景增加 recorder：`step` 包住交互，浏览器事件记录请求开始、响应和结束，不录制输入值与正文。运行结束后，以明确账户、服务、时间窗口调用只读 Cloudflare telemetry，或导入已有原生导出。Node collector 接收环境凭据；面板只处理报告文件。

浏览器响应的 CF-Ray 与原生请求记录的 CF-Ray 在规范化后可作为明确关联依据，再核对方法/路径与唯一性。`$metadata.requestId` 不是 CF-Ray。不能只按 URL 和时间把并发请求强行合并。每个 HTTP 请求仍保留自己的 trace；不宣称原生不支持的跨请求/外部服务自动分布式追踪。

现有 tracing 为10% head sampling，不能保证每个浏览器请求都有完整 span。工具必须把全部观察到的浏览器请求显示出来，并说明哪些已有完整服务端证据、哪些缺失。查询完成不等于 span 完整；上限、截断、缺父节点、延迟上报与后台工作都需要独立覆盖判断。后续若要接近完整的诊断运行，应另选受控环境的采样方案并验证成本；本阶段不修改生产采样。

## 面板任务

以运行与步骤列表进入；主区显示本步骤的请求和资源汇总，选中请求后显示 invocation/span 时间线与细节。用户应能直接发现：“一次 Teams 点击发了几次会话读取”“这三次 D1 属于一次身份投影还是三个重复投影”“SQL 只花6ms为何 binding 花1.6s”。

面板保留未关联请求、缺数据状态、预算原因和单位。累计并发耗时不能替代点击耗时；`app.request` 结束不能替代 streaming responseEnd；未知指标不能显示成0。过滤用于缩小证据范围，导出用于复现同一报告。空、格式错误、部分覆盖与完整运行分别提供明确状态和可用操作。

## 集成与验收

交付优先级是稳定合同、真实采集与关联、共享报告，再是面板展示；不先画一套静态数字。已有 `perf:audit` 继续拥有预算计算。独立工程查看器复用当前 React/Vite 与设计系统资源，产物不需要应用数据库或新增观测供应商。

验收包括：一个交互多请求、精确/歧义/缺失关联、重复原生导出、D1 batch、重叠和后台 span、未采样/截断/失败、脱敏与非法导入；浏览器操作实际执行导入→步骤→请求→span→导出。真实 Cloudflare 对照用于验证适配和覆盖，人工 fixture 只验证解析/交互/规则，不伪装成线上采样。


## 维护入口与本地运行

准确声明在 [scenario-contracts.ts](../../tools/trace-performance/scenario-contracts.ts)。
[scenario-report.ts](../../tools/trace-performance/scenario-report.ts) 提供 `buildScenarioReport` 和
`summarizeScenarioRequests({ report, requests })`；后者由整次运行、步骤选择及导入校验共用，按
invocation 别名去重。所选请求有缺失/歧义关联，或 invocation 未完整覆盖时，资源总量为 `null`；
单个 invocation 仍保留已观察到的调用及覆盖原因。`0` 只表达已覆盖范围内确实没有调用。
[严格导入](../../tools/trace-performance/scenario-report-schema.ts) 的 `parseScenarioReport` 接受 JSON
文本或对象，检查版本、大小、字段、别名引用、span 环路及同源汇总；未知字段和私密原始字段被拒绝。
它验证格式/一致性，不能验证提供者是否诚实地声明了原始采集的完整性。

不需要云凭据即可重建安全示例：

```sh
node packages/tooling/src/commands/build-scenario-report.mjs \
  --browser tools/trace-performance/scenario/example-browser.json \
  --capture tools/trace-performance/scenario/example-capture.json \
  --policy tools/trace-performance/scenario/example-policy.json
```

此命令输出共享 JSON，示例有未关联请求和部分原生数据，因此退出 **3**。它由人工原生格式 fixture
驱动，不是线上测量。可直接导入的结果为
[rich report](../../tools/trace-performance/example-scenario-rich-report.json)；
[minimal report](../../tools/trace-performance/example-scenario-report.json) 展示缺失证据状态。
CLI 必填输入也可分别由 `SCENARIO_REPORT_BROWSER`、`SCENARIO_REPORT_CAPTURE`、
`SCENARIO_REPORT_POLICY` 提供；显式 CLI 覆盖 ENV。`--output` / `SCENARIO_REPORT_OUTPUT`
缺省时写 stdout，提供路径时仅新建 mode0600 文件，拒绝覆盖。退出码：**0** 完整合规、**1** 已观察到
违规、**2** 输入/输出失败、**3** 证据不足。stderr 不输出私密路径、正文或原生错误。

## 围绕既有 Playwright journey 录制

使用 [recorder](../../tools/trace-performance/scenario/scenario-recorder.ts)，不另起浏览器或替换真实断言：

```ts
const recording = createScenarioRecorder({
  page, scenarioId: "teams-navigation", environment: "preview", release: "candidate-1",
});
try {
  await recording.step({
    label: "Open teams", kind: "click",
    run: async () => {
      await page.getByRole("link", { name: "Teams", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
    },
  });
} finally {
  const browser = await recording.stop();
  await writeScenarioJson({ path: "private-browser.json", value: browser });
}
```

示例 label/environment/release 是开发者预先声明的静态标识；不得从 DOM、输入框、错误正文或业务
数据生成。录制器只监听传入 `page`，保留每个可见的 HTTP 请求，包括 step 外的请求；step 必须
顺序执行，一个 step 可以包含多请求。异常保持原样抛给原测试，仅记录有限失败状态。`stop` 移除监听，
最多等待2秒元数据任务；未完成/失败/达到上限均留在记录或覆盖原因中，不等待全局 networkidle。
上限为100步、500请求、10000原生 spans、每个文件8MiB；溢出不是成功覆盖。

请求时间是录制端收到生命周期事件的相对时间；不冒充浏览器底层精确 wire timing。编码字节来自
Playwright `request.sizes().responseBodySize`，传输字节为该值加响应头大小；不读取 body。
该接口无法直接提供解码大小，故保持 `null`。只有 CF-Ray、Content-Type、CF-Cache-Status 三个响应
header 被读取；不读取请求 headers、cookie、认证/Action值、正文或 query。HTTP URL 只保留 pathname。

`cacheSource: service-worker` 仅表示 Service Worker 产生响应，可来自缓存，也可转发网络；精确
native Ray 匹配仍可成立。`unknown` 不表示网络请求或缓存命中。页面监听看不到独立 worker 发起的
warming/网络请求，`coverage.limitations` 明示 `page_only_worker_network_unobserved`；不能据此
宣称观察到整个浏览器网络。需要 context-wide 观察应另行定义来源与重复语义，本层不推测。

## 显式只读 Cloudflare 采集

仅由已有精确读取授权的操作者运行；实现/单测使用注入的 fetch，不读取真实 token 或访问云。

```sh
node packages/tooling/src/commands/collect-scenario-telemetry.mjs \
  --account ACCOUNT_ID --service WORKER_NAME \
  --from EPOCH_MS --to EPOCH_MS --output private-capture.json
```

`CLOUDFLARE_API_TOKEN` 只从该进程 ENV 读取，绝不查找 `.env`、Wrangler、浏览器或其他凭据文件。
账户、服务、毫秒时间范围、输出路径均无默认值；对应 ENV 为 `SCENARIO_COLLECT_ACCOUNT`、`SERVICE`、
`FROM`、`TO`、`OUTPUT`（都带 `SCENARIO_COLLECT_` 前缀）。`--limit` 默认1000，最大5000；
`--sampling-rate` 默认0.1，操作者须与实际采样配置一致，对应 `SCENARIO_COLLECT_LIMIT`、
`SCENARIO_COLLECT_SAMPLING_RATE`。CLI 优先于 ENV，无配置发现或凭据回显。

collector 只对原生 telemetry/query 发一次只读查询 POST，不保存查询、不修改资源、不跟随重定向；
时间窗至多15分钟、请求期限25秒、响应至多8MiB。原始返回只在内存解析，先投影再以 mode0600
新建文件，拒绝覆盖。SQL/参数/正文/header dumps/日志/未知属性不会落盘；未识别的 span 名称
降为 `other`，保留关联所需 IDs、无 query 路径及有限数值。stdout 只有 query 状态/截断布尔值及 span/invocation 数量。原生 query 与历史采样使用相同的 `view: events`，
没有单独的 include-spans 选项；有 invocation 而无 span 时保留 `native_span_samples_absent`，不猜测
是采样、摄取延迟还是其他缺失。查询完成仍不等于已经获得 span。
采集退出 **0** 仅说明有界查询完成，**3** 为查询未完成/达到上限，**2** 为输入或采集失败。

collector 不知道异步摄取是否遗漏叶 span，故 `samples` 留空；关闭的 root 和 query 完成不能自动
声称完整。导入真实 trace 时，应由可信采集者补齐既有 `TraceCapture.samples` 的场景人口、完整性
和期望 span 数。没有这些证明，报告可观察/关联原生资源，但预算验收仍不足。stream completion
也只消费独立证据，不从浏览器与 Worker 不同起点的时间相减；不会用 handler/root/wall 冒充 body 完成。

## 共享策略、来源与可比较性

报告的 `policies` 从既有 auditContract 投影：稳定场景ID、最少样本、身份计数区间、D1作用域/上限、
逻辑 operation 的计数规则和 stream 要求。数组顺序与 audit 的预算序号一致，不复制计算引擎。
原始人口描述和路径不分享；可用静态 `populationLabels` 提供有限角色/数据标签，否则以场景ID表示。
`allowedSpanNames` 和 `allowedOperationIds` 是明确释放名单；未知名字为 `other`/`null`，路线只显示
匹配到唯一模板的 label，未知或歧义路线显示 `unmapped-route`。

`run.capturedAtMs` 来自录制开始时钟，`environment`/`release` 只来自显式开发者标签，无 Git/云发现。
这些来源和 `policies` 可选，以便旧版报告缺少时显示未知。比较时保持场景人口、locale、数据状态及
execution/service geography 一致。报告只证明所给证据的内容，不认证该报告的来源或承诺跨运行 SLO。
