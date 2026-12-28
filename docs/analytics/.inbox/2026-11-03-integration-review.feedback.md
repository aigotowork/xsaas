# Analytics 接入审查（2026-11-03）

> [文档地图](../../README.md)

## 后续处理

以下原审查与测试数据保留为历史事实。用户随后授权实施，并要求本轮不运行测试／单测；本轮实现和静态检查以[完善任务](../../../.controller/analytics/tasks/completion.md)为准，不沿用下方旧候选通过率作为验收。

| 发现 | 本轮处理 |
| --- | --- |
| Google tag 命令形态 | 改为官方 Arguments 队列入口；未向真实 GA 发送事件 |
| 认证依赖环 | 身份解析留在 Web Action 边界；低层归因只收显式 userId／原生 headers |
| 商品浏览／选择 | 定价卡片接入真实 viewport 曝光和可信入口选择，复用 commerce 目录与唯一 collector |
| 未实现详情／搜索／首次价值 | 详情和搜索显式标为产品扩展；首次价值保持产品事实，不从列表／autocomplete／bootstrap 推断 |
| 后台元信息不足 | 单一事件目录拥有分类、前提、接线路径和限制；筛选汇总、场景／查询覆盖及配置引导消费同一目录 |
| 配置引导与新产品隔离 | setup 增加安全检查和普通变量同步，secret 保持手动；改项目名时清除继承 GA 配置并关闭采集 |
| Property 校验重复 | config 与 external-resources 共用数字 Property ID predicate |
| ICU 断言 | 已同步源码占位符，不运行测试，也不声称历史失败已通过 |
| 实际 Property 配置和报告 | 已提供可执行引导；真实凭据配对、维度／关键事件、查询兼容性与收数仍由目标 Property 的外部操作确认 |

## 原审查记录

范围：当前共享工作区的 Analytics 配置、浏览器采集、账号／工作区与 commerce 接线、原生事件／查询目录、后台和相关单测。没有修改业务代码、启用采集、写入生产配置、部署或向 GA 发送测试事件；没有访问真实 Property。当前工作区存在其他任务的未提交修改，本记录不代表某个生产版本的验收。

结论：分析体系已有明确设计和大部分基础实现，但尚不能作为已验收的产品模板能力。优先修复 Google tag 命令封装，再补齐实际产品所需事件，最后完成测试 Property 的端到端收数、维度和报表验收。

## P1：Google tag 命令形态不兼容

- 位置：[google-tag.ts](../../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/browser/google-tag.ts) 的 `command()`，当前第 25–27 行：rest 参数生成普通数组，再 `layer.push(args)`。
- Google 的标准 `gtag` 将函数的 `arguments` 对象入队。此次取得官方 `https://www.googletagmanager.com/gtag/js?id=G-TEST123456`，只读取源码并单独执行其消息类型判定函数；没有执行完整第三方脚本或发送采集请求。
- 官方运行时先将 `Array.isArray(message)` 分到旧式数据模型方法调用路径；仅对 Arguments 形态进入 `config/event/get/consent` 命令分发。其判定接受 `[object Arguments]` 或自有 `callee` 属性。当前普通数组测试结果为 `isArray=true / isGtagCommand=false`；标准 `arguments` 为 `false / true`。
- 影响：当前 `config`、`event`、`get` 等不能按 gtag 命令正常分发；脚本 `onload` 仍可将 tag 标成 ready，因此“脚本已加载”会掩盖初始化／发事件失败。`get(client_id/session_id)` 失效还会阻断浏览器归因同步，使依赖该上下文的后端事件无法取得投递资格。
- 测试盲区：[collector-runtime.test.ts](../../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.test.ts) 完整 mock 了 `./google-tag`；现有后台 E2E 主要验证后台操作和不采集，不证明官方 tag 适配正确。
- 建议：采用官方支持的 Arguments 命令入口形态，并对真实 `google-tag.ts` 的入队对象和回调增加兼容性验证。随后在专用测试 Property 核对浏览器 `page_view` 和实际后端事实事件，不能以 mock 回调或 HTTP 2xx 替代。

## P2：归因适配与认证存在动态依赖环

本轮 fallow 报告唯一循环：`request-attribution.ts → server/request-context.ts → utils/auth.ts → auth/server.ts → auth/analytics.ts → request-attribution.ts`，已逐段核对源码。前两段及回读 session 的边为动态 import；认证 hook 当前显式传入 headers/userId，会走不读取 session 的路径，因此没有证据证明发生运行时无限递归或初始化失败。

这是实际的模块依赖环和维护负担。建议将 session 解析留在 Web action 边界，Analytics 归因底层只接受已解析的 headers/userId/context；复用现有显式输入路径，避免增加通用事件框架。以依赖环消除及现有归因／认证单测行为保持不变为验证标准。

## 已实现与覆盖边界

已复用并核对[架构文档](../architecture.md)现有的依赖图：RootShell → 唯一 browser collector → 同意／安全页面规则 → Google tag；业务服务 → 事实投影 → D1 outbox → 现有 Queue／cron → Measurement Protocol。目录同时供 payload 校验与后台读取。

| 项目 | 当前源码／文档证据 | 判断 |
| --- | --- | --- |
| 配置和同意 | 默认关闭；浏览器只获得 Measurement ID；MP secret 仅服务端；unknown/denied 不加载 tag，支持撤回 | 设计合理，真实部署配置未核验 |
| SPA 与字段治理 | 已提交 pathname 驱动手动页面访问；`send_page_view:false`；私有路径模板化；字段白名单、固定枚举和金额校验 | 设计合理，受上述 tag 缺陷影响 |
| 服务端投递 | D1 source key 唯一约束、claim、超时、有界重试、cron 恢复；HTTP accepted 与实际 GA 观测分开 | 已有实现，不保证所有业务事实可恢复 |
| 账号／工作区 | 已有注册、显式登录、首次验证、显式创建工作区和邀请成功边界接线；认证模块另有当前迁移后的测试 | 受有效浏览器上下文约束；部分事实 best-effort |
| native commerce | checkout、已核实支付、退款、部分订阅状态投影；稳定交易身份与 invoice 行聚合 | 不覆盖全部 legacy subscription；缺失／过期归因不会合成身份补报 |
| 商品浏览和搜索 | `view_item_list`、`view_item`、`select_item`、`site_search` 已定义，未找到实际业务生产者 | 目录存在不表示漏斗完整 |
| 内容访问／CTA | 固定路由白名单；只记录显式标记的 CTA | 动态博客／文档正文及未知路由未覆盖；不是全部页面／点击 |
| 产品首次价值 | 文档提供扩展方法，平台未定义适用于所有产品的实际成功事实 | 每个产品需要明确 activation 事实 |
| 来源归因 | 外部 referrer 只保留少量登记 origin，未采集 UTM/campaign | 只支持部分来源，不能承诺完整营销归因 |
| 租户与经营分析 | 不发送 workspace/user ID，无跨设备 User-ID；GA 不承担完整业务账本 | README 的 Per-tenant Analytics 不能视为已实现租户隔离报表；MRR、续费、留存和关系级转化需业务数据口径 |

另一个模板适配点：默认 acquisition 漏斗以 `workspace_created` 为一步，但该事件明确排除自动 personal workspace bootstrap。只使用个人工作区的产品应替换成自己的首次价值步骤，不能直接套用并解释为完整账号激活。

## 查询和图表的完成度

- [事件契约](../events.md)和 [events.ts](../../../packages/saas-server/src/modules/analytics/catalog/events.ts)：16 个事件、10 个受控自定义维度，定义成功事实、字段、去重及 key event 建议。
- [场景文档](../scenarios.md)和 [scenarios.ts](../../../packages/saas-server/src/modules/analytics/catalog/scenarios.ts)：12 个场景、16 个 Data API `runReport` 配方，已有日期窗口、统计粒度、维度／指标、EXACT/in-list 过滤、排序、limit/offset 和自定义维度前置条件。
- `/admin/analytics` 已有场景、查询、事件三视图，可以复制 JSON／端点及 Explore 操作步骤，并打开 Property。后台没有执行 Google 查询或绘制远端实际数据图表。
- `runReport` 配方是聚合趋势查询，不是有序漏斗；Explore Within 约束相邻步骤，不能冒充累计 7／30 天 cohort。精确 cohort、财务和邀请关系回源 D1／Stripe。
- GA Explore 的图表类型与配置方法已设计，但未见真实 Property 中已保存报告、维度注册、key event 设置、查询兼容性与真实数据结果的验收证据。后台也不会自动创建这些 Google 资源。
- Data API 请求仍需操作者提供 OAuth 和 Property 读取权限；有请求 JSON 不等于已有可执行的授权查询服务。D1 回源目前是口径说明，不能当作已交付对应 SQL 或 BigQuery／Looker 看板。

## 本次检查结果

执行：`pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/analytics apps/starter/host/src/app/[locale]/_components/runtime/analytics apps/starter/config/tests/analytics.test.ts packages/saas-server/src/modules/identity/auth/analytics.test.ts 'apps/starter/host/src/app/[locale]/(app)/(admin)/admin/analytics'`。

- 20 个测试文件中，19 个通过，后台 UI 文件失败；共 386 项，380 通过、6 失败。
- 6 项均为 en/es/zh 的 acquisition 与 checkout_funnel 展示断言。[analytics-ui.test.tsx](../../../packages/saas-admin/src/features/analytics/analytics-ui.test.tsx) 第 49 行用 `.replace("{days}", ...)`，而三语目录已是 ICU `{days, number}`；实际渲染已替换成数字，测试仍期待原始占位符。该结果是测试断言漂移，不证明实际漏斗页面故障。
- 单独以 JSON reporter 复核后台 UI：84 项，78 通过、6 失败；结果 `/tmp/xsaas-analytics-review-ui.json`，日志 `/tmp/xsaas-analytics-review-ui.log`。
- 未运行本轮生产 build、真实 D1 integration 或浏览器 E2E；已有历史记录不替代当前共享工作区验收。
- `pnpx fallow audit` 已执行，exit 1：dead code 111 项、complexity 604 项、duplication 96 组、diff risk 38 项。该结果针对有大量其他任务修改的整仓，不将全部发现归因于 Analytics；完整日志 `/tmp/xsaas-analytics-review-fallow.log`。

## 建议的收口顺序

1. 修复 Google tag 命令适配并覆盖其测试盲区；修正 ICU 断言漂移。
2. 为实际产品选择必须完整的路径，接入商品曝光／选择／详情、适用的搜索和首次价值事件；个人／团队产品分别选择正确的激活步骤。
3. 在专用测试 Property 验证 Measurement ID／MP secret 配对；核对增强衡量与重复安装设置、同意／撤回、SPA 页面数、浏览器到真实后端事实的归因，以及 purchase/refund 交易去重。
4. 注册所需 custom definitions、配置 key events，执行 metadata／checkCompatibility 和真实查询，保存最小一组实际可用的 GA 报告并保留观察窗口和延迟证据。
5. 为每个模板派生产品记录独立 Property／环境、事件 owner、启用场景和验收结果；经营精确值另从领域数据计算。不要在收数未验收前把“配置可尝试”标为生产分析就绪。
