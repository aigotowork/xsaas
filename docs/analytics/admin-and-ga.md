---
schema: document
description: 管理后台的 GA4 场景目录、配置状态和外部跳转边界
---

# 后台场景目录与 GA4 跳转

> [文档地图](../README.md) · [领域入口](README.md)

## 当前实现

已实现 `/admin/analytics`，三种 URL 视图共用同一原生目录：[路由与模块说明](<../../packages/saas-admin/src/features/analytics/README.md>)。入口先执行 `requireAdminOrRedirectHome()`，再读取安全投递摘要和 analytics 外部资源；页面通过统一 `AdminPage`、AntD 和现有管理后台 provider 组合，不引入另一套壳。

| 视图／路径 | 当前可执行操作 |
| --- | --- |
| `/admin/analytics` 或 `?view=analysis&scenario=acquisition` | 按业务问题、领域或事件／字段检索场景；阅读统计单位、分母、日期、相邻步骤 Within 间隔、精确维度／指标／过滤、Explore 操作、限制和回源规则，复制同一份界面步骤 |
| `?view=queries&scenario=checkout_funnel` | 阅读每个原生查询的业务问题与粒度、复制原样 Data API JSON 正文或带 Property ID 占位符的端点；查看完整 filter、日期、分页和自定义维度要求 |
| `?view=events&q=purchase` | 按类别、来源、源码接线状态检索；查看筛选结果的事件／接线／扩展／关键事件数量、精确字段及展开的能力前提、生产者路径和限制 |

场景、事件与查询只从 `packages/saas-server/src/modules/analytics/catalog/scenarios.ts` 和 `events.ts` 读取；`Client.Admin.Analytics` 拥有 en/es/zh 的人类文案，机器参数保持原样。场景选择、类别、来源、接线状态、搜索词与视图保存在 URL。桌面并排场景目录与工作区；窄屏使用选择器保留同一对象与复制操作。配置状态与 GA 入口直接可见；配置步骤和投递诊断在本地折叠区域，保留 pending/retry/unknown 摘要及不可用标记。复制反馈复用 `useAdminCopy()` 的 `App.useApp()`，外链直接复用 `ExternalResourceLinks`。

事件目录拥有唯一的分类、能力前提、源码接线与限制声明。后台的 14 种已接线／2 种产品扩展是元信息数量，不是 Google 中的事件数量；每个场景和查询分别派生覆盖，列表曝光／选择查询可用不意味着缺少 `view_item` 的完整场景已就绪。`session_start` 单列为官方 tag 自动事件依赖。自动 personal workspace bootstrap 不计入采用，个人产品须补充自己的首次价值。

配置引导解释开关、Measurement ID、数字 Property ID 和 Worker-only MP secret 的不同职责，提供增强衡量关闭项、自定义维度、目录派生的 key event／扩展清单，以及真实 Property 观察步骤。链接沿用配置页、资源页和 GA resolver；完整操作见[配置指南](setup.md)。引导不展示任何 Secret 值，也不请求 Google API。

配置状态来自 `getAnalyticsDeliveryStatus().configuration` 的安全投影，区分 `off`、`incomplete`、`configured-to-attempt` 以及浏览器／服务端分别具备的尝试条件。投递区独立显示加载时的本地快照：只统计诊断保留期内的 outbox 行，不与当前 GA 日期窗口混用；数据库不可读时明确 unavailable。pending/retry/unknown 摘要与不可用状态不藏在展开区内，accepted 明确仅为 HTTP 受理。无远程 Google 请求、账号登录、token 存储或收数健康结论。

GA UI 的 **Within 是相对上一步的间隔**：checkout 每步 7 天的两次转换可能跨 14 天；它不能保证进入到付款总计 7 天内。精确固定期限队列、完整付款／退款与 MRR 等仍按场景指向 D1／Stripe。`runReport` 只展示活动或拆分，不能证明漏斗顺序。配方要求管理员在自己的 API 客户端提供 OAuth 与 Property 读取权限，并核验维度／指标兼容性、阈值、抽样及分页。

此前候选的 unit、真实 D1、构建和浏览器记录保留在[历史集成任务](../../.controller/analytics/tasks/integration.md)，不作为本轮改动的验收。2026-11-03 按用户要求未运行测试或单测；本轮实现及静态核对见[当前任务](../../.controller/analytics/tasks/completion.md)。新增筛选／覆盖／引导的实际渲染和真实 GA Property 收数尚未验证。

## 目标体验

`/admin/analytics` 是运营/产品管理员的**分析目录与配置诊断**，不是另建一套 GA 报表。首页按问题场景组织事件和查询方法，避免让用户从一张事件名清单猜如何使用。

每个场景行或详情应展示：

| 字段 | 内容 |
| --- | --- |
| 业务问题 | 场景要回答的问题，如获客到注册、认证方式、协作采用、购买漏斗、内容自助 |
| 可用性 | 当前产品功能是否启用、场景是否有足够事件定义；不把历史配置存在等同于业务事件已接线 |
| 事件序列 | 事件名、精确事实说明、关键字段和需要在 GA 注册的 custom dimensions |
| 统计口径 | 用户/会话/事件的分母、推荐日期窗口、GA 观察限制及需要回源的数据 |
| GA 操作配方 | Explore 类型、维度、指标、filter、funnel 步骤和逐项设置说明 |
| 外链 | 打开已配置的 GA Property 入口；若未配置则打开 Google Analytics 服务级入口，并列明缺少 `GOOGLE_ANALYTICS_PROPERTY_ID` |
| 可复制内容 | 复制步骤/过滤条件，或复制有 API 权限场景的 `runReport` JSON；不要求用户反复抄事件 schema |

场景展示顺序按产品使用路径排列，不按事件字母表排列。可用筛选只限场景类别、功能启用状态或分析端类型，不在后台暴露任意 SQL/GA 查询编辑器。

## 配置和运行状态

Property ID、Measurement ID、API Secret 和采集总开关具有不同职责：

| 检查项 | 可以说明 | 不能推断 |
| --- | --- | --- |
| `GOOGLE_ANALYTICS_PROPERTY_ID` 存在 | 管理员可以打开 Property 首页 | Web tag 已安装、Measurement ID 正确、数据正在进入 GA |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` 存在且格式有效 | 浏览器 collector 有可用目标 ID | 用户已同意、广告阻挡未拦截、事件已被报告处理 |
| MP secret 在 Worker Secret 中配置 | 服务端有发送请求所需密钥 | secret 与 Property/stream 匹配，或 Google 已接受/处理事件 |
| `FEATURE_ANALYTICS_ENABLED` 开启 | 部署允许尝试采集 | 同意资格已满足或每个业务 producer 都有实现 |
| D1 outbox/队列状态 | 本地 pending/retry/expired/transport accepted 的数量 | `transport_accepted` 等于 GA 最终报告数 |
| GA 最近事件查询（若未来集成官方 Data API） | 授权可读 Property 的最近观测 | 全量账号数、财务账本或没有延迟/阈值 |

默认展示 `off`、`incomplete configuration`、`ready to attempt` 或 `delivery has pending/retry` 等可证实状态。不得显示“GA 正常收数”，除非通过 GA Data API 或可复核 Property 报告观察到事件；即使有观测也标明观察时段和 consent 限制。后台 DTO 不返回 Secret、原始环境、个人 ID、完整 queue payload 或 GA 用户标识。

首版状态检查只读取本地配置投影、场景注册表和已有投递诊断，不调用 Google 登录/API，不主动发送 ping，不探测外部 Property 权限。

## 外部资源与直达链接

仓库已有外部资源模块负责 GA 链接构造：[资源解析器](../../packages/saas-server/src/modules/external-resources/resolve.ts)只使用显式数字 Property ID，并将其映射到 `https://analytics.google.com/analytics/web/#/p{ID}/reports/intelligenthome`；缺失时指向 Analytics 服务首页。`G-...` Measurement ID 不能用于该链接。后台应消费同一个解析结果，禁止自行拼接 Property ID 或再造一份 link resolver。

当前资源类型为 `analytics`，它的 areas 是 `config` 和 `seo`，没有 `analytics` area。场景目录可以从已授权的资源 DTO 中选择 `kind === "analytics"`。如确有统一 area 扩展需要，应与 external-resources owner 协调修改其 contracts、目录和测试；不要在 Admin 页面本地复制资源定义。

现阶段能承诺的是 **Property 级直达**。Google Analytics Explore 的带参 URL 状态不是本项目已验证、由 Google 文档保证长期稳定的公开接口；不能把手工构造 `#/p.../explore?...` 当作可交付能力。场景目录使用 GA Property 直达 + 一键复制查询 recipe，用户按 UI 配方构建报告。

将来若用户确实需要查询直达，可先验证目标 GA UI 对保存报告/分享链接的公开语义与权限边界，再选择一种明确路径：管理员保存经 host 校验的 GA 分享 URL，或后台通过 OAuth/Data API 提供只读报告。不能接受任意外链、保存 API Secret、用 Property ID 当 Measurement ID，或默认为跨客户 OAuth。

## 后台实现边界

- 管理员授权后，server component 读取安全的配置/资源投影与静态场景目录；没有请求时不读 Google API。
- 可复制 `runReport` 请求应只包含固定 endpoint recipe 和公开 Property ID 占位符；绝不含 bearer token、API Secret 或用户数据。
- 文案走所有 locale catalog；场景参数名、GA event name、API 字段和状态 code 是机器标识，保持原样。
- 后台的事件定义、帮助说明和 query recipe 从原生场景 registry 派生；文档仍解释语义与限制。不要维护三份互不校验的场景列表。
- 外链使用明确的 `target="_blank"`/`rel="noopener noreferrer"` 规范并保留后台上下文。场景打开失败时仍能复制配方。

## 验收示例

1. Property ID 未配置时显示缺项和服务级链接；页面不会因采集未启用而报错。
2. 只配 Property ID 时明确标成“可打开 Property”，不标“collector ready”。
3. 完整配置但事件还未产生时可查看场景配方；不显示伪造的事件数或健康状态。
4. 点 GA 链接使用外部资源 resolver 的结果；Analytics 管理 DTO 与复制配方不含 Measurement ID 值、Secret 或业务身份。浏览器 collector 的公开 Measurement ID 属于独立 public config 合同，不能把它误作 Property ID；Secret 始终留在 Worker。
5. 每个首批场景都有事件序列、字段、分母、窗口、GA UI 步骤、限制、数据源优先级及可用复制 recipe。
