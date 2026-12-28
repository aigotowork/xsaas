---
schema: document
description: SaaS 模板业务项目和开发 Agent 的 GA4 事件设计与接入方法
---

# 业务项目分析接入指南

> [文档地图](../README.md) · [领域入口](README.md)

本指南供复用模板的产品团队、业务开发者和专门 Agent 使用。先阅读[架构](architecture.md)、[平台事件契约](events.md)和[场景查询配方](scenarios.md)。业务项目的目标是让产品事实有统一、可解释的分析出口，不是尽量增加事件数量。

## 从问题到事件

新增事件前，先用一段话回答：

1. 谁要根据这条数据做什么决定？具体问题和预期行动是什么？
2. 分析对象是 event、session 还是 user；分母、时间窗口、比较维度是什么？
3. 成功的唯一权威事实是什么，在哪个服务/数据写入边界发生？失败、重试和重复调用如何处理？
4. 用 GA 推荐事件是否语义完全一致？若不一致，稳定的 `snake_case` 自定义名称是什么？
5. 所需参数是否都有界、低基数、无个人信息，并且已在 GA 查询场景中使用？
6. 数据应进入 GA、产品数据库、账务、审计还是 tracing？GA 是否是合适的回答工具？

如果无法定义明确场景、分母或事件生产者，不新增事件。若想知道业务对象间的关系、精确金额、配额或用户个人数据，应先用业务数据源而不是 GA。

## 选择唯一生产入口

| 数据类型 | 生产入口 |
| --- | --- |
| 页面访问、公开内容、明确 CTA | 统一浏览器 collector；中央导航和声明式 CTA 委托，不在每页初始化 GA |
| 公开商品曝光／选择 | 复用 `browser/reporting.ts` 交给唯一 collector；服务端使用 commerce 安全目录，不复制商品映射 |
| 产品搜索完成／商品详情／首次价值 | 先定义真实事实及输入契约，再扩展相应 collector 或服务端 producer；现有 autocomplete 和页面访问不能代替 |
| 账号、工作区、邀请等明确成功事实 | 拥有该业务规则的 Auth/Workspace 服务，在权威写入成功后调用 analytics event producer；不同 Action/UI 不复制规则 |
| 结账、购买、退款、订阅状态 | commerce/billing facts 的一次性投影；使用稳定交易身份和原始业务时间，不能从价格按钮或 webhook handler 自行发 purchase |
| API/MCP、邮件、后台、安全、基础设施 | 各自的审计、usage、通知/邮件状态、日志或 tracing；默认不进入 GA |

统一切面适用于 page view、显式标记的 CTA、公共配置开关、route privacy policy、locale 和归因上下文。**它不能凭 `onSuccess` 识别账户创建、支付、邀请接受或首次价值。** 将一次业务事实的定义留在领域服务，采集层负责把已批准事实映射到 GA contract。

## 维护一份采集目录

`catalog/events.ts` 同时拥有字段校验、分类、来源、能力前提、生产者路径、`wired/product_extension` 状态及限制标识。增加或完成生产者时在此更新；后台筛选、分类计数、场景和单条查询的覆盖均从这里派生，不另建后台事件表或接线映射。`wired` 只证明源码存在，不证明部署已启用或 GA 已观察到数据。

查询与 Explore 步骤保存在 `catalog/scenarios.ts`，人类说明由三语 `Client.Admin.Analytics` 展示。变更时同步业务说明和 locale，再运行现有 i18n 生成器。场景必需事件与可选步骤分开；不能因为一条注册查询可用，就把缺少详情生产者的购买漏斗标成完整。

本模板的列表曝光与选择只覆盖定价卡片；独立详情页接通后才将 `view_item` 改为 wired。搜索需有完成回调，再通过相同同意／安全字段边界扩展入口，不直接调用 `gtag`。个人工作区自动 bootstrap 不算采用；个人产品按自己的持久化首次价值事实选择激活步骤。

## 事件 schema 和隐私

- 优先重用[事件目录](events.md)已有事件与参数；相同语义不创建 `my_product_signup` 等平行命名。
- 自定义业务价值事件必须加入产品自己的场景表，明确事件触发状态、字段白名单、测试 payload、推荐 GA Explore 查询、分母、时间窗和“数据库为准”的指标。
- 所有字符串/数组设长度和数量上限。参数从枚举/目录取值，不把任意对象 JSON 透传给 GA。
- 不在 GA 用户属性或自定义维度使用邮箱/邮箱 hash、用户/租户/团队/邀请/payment ID、token、搜索词、自由文本、原始路径 query 或完整报错。电商仅按[交易契约](events.md#事件资格与支付细节)传规范 `transaction_id`，不用于用户识别；商品分类使用安全稳定的 catalog ID/name。
- 不在首版使用 GA `user_id`。跨设备或 tenant cohort 需求单独进行隐私评审，不能临时把业务主键打点。
- 只在明确支持的页面种类发送 title/path。登录态路由将动态 segment 变为路由模板；查询参数必须按 allowlist 处理。
- 分析同意与功能开关分开检查。事件不依赖被拒绝/阻挡期间缓存补发；撤回时不再加载/发送，并按投递规则阻止仍待发送的上下文。

## GA 报告准备

1. 确认场景会用到哪个标准 GA dimension/metric，或是否需要为参数建立 custom definition。
2. 自定义维度必须低基数、具体、可解释，配置时登记 event-scoped dimension；GA 属性的自定义定义额度有限，不为每个页面/产品 ID 新建字段。
3. `eventName` 用 EXACT filter；用 funnel 展示顺序，用 free form 展示分类。明确渠道 dimension 取 first-user 还是 session scope。
4. Event count、Total users、Sessions 与 key event rate 是不同口径；事件不自动变成 key event。购买和注册建议标记 key event 前，先验证去重和真实成功边界。
5. 记录报告看的是同意后观测人群，GA 报告延迟/阈值/身份缺失会影响数值。精确收入、活跃租户和关系表转化回业务后台核对。

当前公共页面访问只接受安全路由模板；外部来源只保留少量 HTTPS origin，未读取 UTM 或自由文本 campaign。因此现有数据只能支持**部分来源归因**，不能将渠道／campaign 细分解释为全部获客。业务项目若需完整营销归因，先建立经隐私评审的来源字段契约和可信采集入口，再扩展场景查询。

GA Explore 漏斗的 `Within` 是**后一步相对前一步**的最大间隔；两次各 7 天的转换可能跨 14 天。不能把它写成“首次触达到付款累计 7 天”的业务 cohort。固定累计期限、跨账号／workspace 关系和精确金额应由 D1／Stripe 的权威事实计算。Data API `runReport` 的事件计数也不能冒充有序漏斗。

服务端事件只使用已同意且仍有效的浏览器上下文；provider／续费不继承旧 checkout 的 `session_id`，无法关联的事实不合成 `client_id` 或身份。首版账号／工作区部分事实和 method／浏览器归因不可从旧记录可靠重建，按 best-effort 标示；native commerce 的有界恢复也受原事实、同意上下文及投递期限约束。商品详情、搜索和自定义首次价值，只有业务 owner 实际接线后才可用于对应报告，真实收数仍需在目标 Property 单独确认。

## Agent 实施交接模板

每个业务分析任务至少交付：

- 问题、使用者及决策；
- event name 和 GA 推荐/自定义依据；
- 精确事实、生产模块、成功/失败/重复语义；
- 参数 schema、允许枚举/最大长度、隐私分类和不采字段；
- GA key event 建议及需要设置的 custom definitions；
- GA UI query recipe 或 Data API dimensions/metrics/filter；
- event/user/session 分母、时间范围、数据延迟和业务数据库回退口径；
- 同意拒绝、功能关闭、无浏览器上下文、重复事实、重试的预期；
- Workers 网络适配必须保留真实宿主的请求构造。网络 mock 不能替代 `Request`／`RequestInit` 兼容性；例如 Workers 不支持 `redirect: "error"`，投递应使用 `manual` 并终止 3xx，避免跟随带凭据的请求。该边界由统一真实 Worker 集成测试验证。
- 只覆盖自身纯规则/mapper 的定向 unit tests。共享集成、全量 lint/typecheck/unit、integration、build、Vinext、E2E 和 fallow 留给统一验收负责人。

Agent 修改业务代码前先搜索 analytics 原生 contract 和已有 producer。事件/场景都应该从单一原生目录派生，避免一份事件在页面、后台文案、schema、服务端映射各写一套。公共路径和共享布局由对应 owner 协调；Agent 不应擅改 shared i18n、RootShell、config definitions、external-resources 或数据库迁移以完成本地打点。

## 交付完成标准

- 事件只在事实满足时产生，且关闭功能/拒绝同意/无许可上下文有清晰 no-op。
- 同一事实没有浏览器与服务端双报；重复请求、webhook 重放和投递恢复不会重复生成交易。
- 用户生成内容、secret、动态私有身份没有进入 event payload、日志、复制 recipe 或 Admin DTO。
- 场景能从 GA UI 配置/复制 recipe，参数已注册或明确说明无法切分；数据口径和局限写给实际使用者。
- 本领域 owner 提供必要的定向单测；整体验证由 Controller 指定的集成负责人统一运行。
