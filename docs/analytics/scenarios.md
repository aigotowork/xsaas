---
schema: document
description: 以 SaaS 业务问题为中心的 GA4 UI 和 Data API 查询配方
---

# GA4 场景与查询配方

> [文档地图](../README.md) · [领域入口](README.md)

事件是稳定的原始信号；使用者从业务问题进入报告，再选择满足问题的事件、分母、时间窗口和切分维度。本文是模板默认场景，不要求每个产品启用所有功能。事件含义见[平台事件契约](events.md)，GA4 的采样、同意和账本边界见[平台分析说明](README.md)。

## 查询前准备

1. 在场景中先确认统计对象是 `events`、`sessions` 还是 `users`。事件计数不是用户数；邀请发送者与接受者通常不是同一用户。
2. 使用 GA4 Property 的 **Explore → Free form** 做分组对比，使用 **Explore → Funnel exploration** 看顺序/掉队。适用时先将场景维度注册为 event-scoped custom definition。
3. 用 `eventName` 精确过滤，不用松散文本匹配事件名。默认时间窗建议 28 天；获客到激活可用 30 天，试验分析还要固定同一观察窗口。
4. 先在后台查看场景和单条查询的生产者覆盖，再检查采集是否启用、consent 是否有覆盖、各事件是否有近期数据。源码接线不等于实际收数，空报表不自动等于产品没有行为。
5. 将报告标记为“GA 已观测、已同意的浏览器人群”。支付金额、workspace 邀请接受率、全量激活等精确业务值回到产品数据库/账单后台确认。

GA4 里 key event 是 Property 级设置；事件名称本身不会自动成为转化。**自定义参数只有注册为 custom dimension 后，才能按该字段切分报告。** `client_id`、`session_id` 也不作为查询维度。

## 场景目录

以下 ID 对应原生 registry 的完整 12 个场景。名称/说明由 Admin locale catalog 展示；事件序列、查询字段、窗口和限制从 registry 读取，文档不成为第二份 runtime 配方。

| ID | 问题与查询口径 | Data API recipe IDs |
| --- | --- | --- |
| `acquisition` | 获客到注册／验证／显式工作区采用；排除个人工作区自动 bootstrap；最近 30 个完整报告日，Within 30 天约束每一步 | `signup_channels` |
| `authentication` | 注册与既有账号登录方式分别计事件/用户 | `signup_methods`, `login_methods` |
| `collaboration` | 工作区/邀请活动；发送者和接受者不是同一人，不能算关系级接受率 | `workspace_adoption` |
| `catalog_browsing` | 商品列表曝光、主动选择、详情访问的 item units；同列表/商品/时间窗比较 | `list_exposure`, `list_selection`, `item_details` |
| `checkout_funnel` | 关闭的用户漏斗，每步 Within 7 天；最近 28 个完整报告日，不承诺累计 7 天付款率 | `checkout_step_activity`（仅活动，不是有序漏斗） |
| `purchase_trend` | 已确认经济交易按日/周/月的数量与 gross revenue | `daily_purchases` |
| `item_purchase_mix` | 已购 item 数量及收入构成，分母为 units，不是 invoice 数 | `purchased_items` |
| `refund_trend` | 实际退款事件/金额与可靠 item 分配；原交易可能在更早窗口 | `daily_refunds`, `refunded_items` |
| `subscription_lifecycle` | 实际订阅状态转移；不等于活跃订阅、收入、取消计划或 MRR | `subscription_states` |
| `content_actions` | 安全页面类型访问与登记 CTA 活动；没有 CTA 曝光时不能叫按钮 CTR | `content_types`, `cta_placements` |
| `site_search` | 已提交搜索与零结果桶；分母为相同 scope/window 全部搜索事件 | `search_coverage` |
| `machine_operations` | API/MCP/邮件的领域操作数据，不进入 GA | 无；审计/tracing/mail 回源 |

GA 场景的 `propertyAction` 为 `{ resourceKind: "analytics", action: "reports", scope: "property", directExploreLink: false }`，引用已有 external-resources resolver 的 Property 报告入口；Property 缺失时由 resolver 提供服务级入口和缺项提示。机器场景的 action 为 `null`。不手工构造 Explore 深链接，不把 Property 可打开等同于已采集/有权限/已观测到报告。

### 获客到注册与显式工作区采用

**问题：** 哪些渠道带来已同意用户的注册，注册后有多少人完成验证、建立第一个真实工作区并到达产品价值？

模板默认关闭的用户漏斗为 `session_start` → `sign_up` → `email_verified` → `workspace_created`，表示显式工作区采用。产品自己的首次价值事件只有在事实契约与生产者就绪后才能追加；个人工作区产品应替换工作区步骤，不能将自动 bootstrap 当作激活。选择最近 30 个完整报告日，在每个后续步骤设置距前一步 **Within 30 days**；用 `Session default channel group` 或 `Session source / medium` 对比触发注册的会话来源，按 `app_locale`、`method` 分析差异。不要同时把 `first user` 渠道和 session 渠道当同一种归因口径。

**解释：** 每一步的 active users/完成率表示 GA 能串联的同意浏览器标识；它不是账号表中的全量注册转化率。Explore 的 Within 约束相邻步骤，不是从首次进入开始的累计 30 天；报告日期也会截断后续观察。精确的“注册后 30 天内激活”账号 cohort、P50/P95 时长由应用数据计算。`workspace_created` 不含自动 hydration 的 personal workspace；若产品首次价值不同，必须定义自己的业务事件，不要把页面访问替代价值。

### 注册方式与登录方式

**问题：** 用户用哪种已启用的认证方式注册和登录？不同方式的后续激活是否有差异？

在 **Explore → Free form** 中，行使用 `method`，指标使用 `Event count`、`Total users`；分别添加 `eventName = sign_up` 与 `eventName = login` 的过滤/分开展示。要看后续激活时改用上一个获客漏斗，并将 `method` 作为 breakdown。

**解释：** `sign_up` 只计新账号，OAuth 登录已有账号是 `login`。事件数可能因同一用户多次 login 大于用户数。若认证流程不返回可信方式枚举，该事件不应猜测字段值。

### 工作区采用与协作

**问题：** 哪些用户显式创建工作区、发出邀请并完成了协作？

在 **Explore → Free form** 中，将 `eventName` 作为行，过滤 `workspace_created`、`invite_sent`、`invite_accepted`，指标为 `Event count` 和 `Total users`，按 `workspace_type` 与 `member_role` 切分。可以另做用户级漏斗观察一个 GA 用户是否先创建再邀请。

**解释：** GA 不能可靠回答精确的邀请接受率：发送邀请者和接受者可能是不同 GA 用户；GA 不接收 invite/workspace ID，不能将邀请记录做行级连接。精确比例应由 D1 按同一 invitation 事实和时间窗口计算。管理员后台访问、自动成员创建、邀请邮件送达都不算接受。

### 方案浏览到付款

**问题：** 方案详情、选择、checkout 和已确认付款在哪一步流失？

当前模板已接入定价卡片曝光和商品入口选择；尚无独立详情页，`item_details` 查询和默认详情到付款漏斗会在后台提示缺少 `view_item` 生产者。列表曝光／选择查询仍可独立使用。定价入口不保证实际 checkout 已预选同一商品，不能据此解释为同商品付款转化；产品需按真实购买路径调整漏斗。

先在 **Explore → Free form** 分别比较 `view_item_list` 的列表商品曝光、`select_item` 的主动选择和 `view_item` 的详情查看，按相同 `itemListId`/`itemId` 和日期窗口比较列表选择率。价格列表曝光是 `view_item_list`，不是详情 `view_item`；item-scoped metrics 的分母是 item units，不是用户或订单。

需要观察结账流失时，在 **Explore → Funnel exploration** 配置关闭的真实产品路径 `view_item` → `begin_checkout` → `purchase`，选择最近 28 个完整报告日，每个后续步骤距前一步 **Within 7 days**，允许中间插入其他事件。两次转移可累计到 14 天，不能称为“首次查看后 7 天付款率”；精确的累计 7 天 cohort 回 D1 或另行验证 API 查询。仅当产品确有独立选择动作且步骤顺序吻合时加入 `select_item`，新增步骤有自己的 Within 约束。以进入详情的 consented active users 为漏斗分母；报告日期截断后续观察，分组优先用 session channel、`app_locale`，不要把 item-scoped metric 与 user funnel 混为一个比例。

**解释：** 仅把已确认正向支付作为 `purchase`。Webhook 与浏览器必须共享同一个 consented `client_id`/可用 `session_id` 才可能落入同一漏斗；超时、拒绝同意或离开后购买会形成可解释的漏斗缺口。D1/Stripe 是全量付款及收入的核算依据，GA 收入是受观测和归因限制的趋势。

同意 context 的 24 小时有效期不等于 GA session 有效。仅可信 web 事实且捕获到发送不超过 5 分钟时携带 session；全部 provider 付款事实及延迟发送省略 `session_id`，保留仍合格的 `client_id`。用户序列仍可能被观察，但 provider purchase 的 session channel breakdown 可能缺失或无法归因。续费不能沿用 checkout session，也不能靠伪造 engagement 或改写发生时间补齐漏斗。

### 购买和收入趋势

**问题：** GA 已观测到的商品购买次数、商品构成和趋势怎样变化？

交易趋势和商品构成是两种 grain。交易趋势在 **Explore → Free form** 用 `date`、`yearWeek` 或 `yearMonth` 做行，精确过滤 `eventName = purchase`，指标为 `ecommercePurchases` 和 `grossPurchaseRevenue`。商品构成另用 `itemId`/`itemName`、`itemsPurchased` 和 `itemRevenue`；不能跨 item 行相加 purchase 数。退款按 `eventName = refund` 单列 `refundAmount`/事件数；可靠分配到 item 时才查询 `itemRefundAmount`。

**解释：** `transaction_id` 使用不含个人信息的 canonical invoice/payment identity，跨 webhook 重放稳定，绝不能用 webhook event ID。同一 invoice 的完整多行按 line identity 聚合为一笔交易。只有正向确认收款才是 purchase；商品行不完整或净额无法与实收/税对账时，只报交易和可信 item，不报 revenue。退款复用原 purchase transaction ID，但每条退款事实需要独立去重键；部分退款可在多个日期发生。GA `grossPurchaseRevenue` 不是净收入或 MRR。

GA 漏斗只显示同意且可被同一 browser/session identity 串联的观察人群；服务端 payment 无有效归因上下文、超出投递/漏斗窗口或发生在另一设备时会缺失。全量付款、以 cohort 为分母的退款比例、净收入、MRR 和 provider 对账回到 D1/Stripe：选定购买 cohort 窗口及后续退款观察窗口，按 canonical transaction/refund identity 连接；将未退款/待定购买保留在分母中并按币种对账。不能用当前退款事件数除以同窗 purchase 数代替 cohort refund rate。

### 内容自助服务与行动入口

**问题：** 用户访问了哪些公开内容、从哪里点击产品动作、搜索是否返回结果？

用 **Explore → Free form**，公共页面按 `page_type`、`app_locale` 分组，指标选 `Views`/`Event count`/`Total users`；CTA 以 `cta_id`、`placement` 分组并过滤 `eventName = cta_click`；搜索以 `search_scope`、`result_count_bucket` 分组并过滤 `eventName = site_search`。若需要从内容进入注册的顺序，使用用户漏斗组合 `page_view` → `cta_click` → `sign_up`，并限定 CTA 场景中的固定 `cta_id`。

**解释：** 登录后 page path 必须是安全路由模板；不要把完整私有路径、搜索词、CTA 文案、href query 或用户生成标题当维度。CTA 没有曝光事件时，点击数/页面访问不是按钮 CTR。`site_search` 的零结果率以同 scope/window 全部搜索事件为分母；不能将各桶 distinct users 相加。默认搜索事件只回答使用量/有无结果，不回答用户搜了什么。

模板当前搜索是 debounce/autocomplete，没有明确完成的提交事实，`site_search/search_coverage` 保留为产品扩展并显示缺项。不能从键盘输入或请求次数推断提交搜索。

### API、MCP 与邮件运营

**问题：** 哪些机器调用、工具操作或邮件达到率发生变化？

这不是 GA 场景。使用 API key/REST/MCP 指标、应用审计、tracing、邮件任务状态和送达回执。GA 的浏览器 session、用户数及 consent 不等同于 API client、MCP agent 或收件人；邮件打开像素也不等同于有意互动。

## Data API 配方

Data API 的 `runReport` 适合脚本化的自由形式趋势；endpoint 为 `POST https://analyticsdata.googleapis.com/v1beta/properties/{PROPERTY_ID}:runReport`。以下示例回答“各 session channel 带来多少 GA 可观测注册事件/用户”，需要 OAuth/API 授权及该 Property 访问权；Property ID 不是 Measurement ID。

```json
{
  "dateRanges": [{ "startDate": "28daysAgo", "endDate": "yesterday" }],
  "dimensions": [{ "name": "sessionDefaultChannelGroup" }],
  "metrics": [{ "name": "eventCount" }, { "name": "totalUsers" }],
  "dimensionFilter": {
    "filter": {
      "fieldName": "eventName",
      "stringFilter": { "matchType": "EXACT", "value": "sign_up" }
    }
  },
  "orderBys": [{ "metric": { "metricName": "eventCount" }, "desc": true }]
}
```

原生单一场景源位于 `packages/saas-server/src/modules/analytics/catalog/scenarios.ts`。每个 query recipe 给出 API endpoint/version、显式日期范围、维度、指标、`eventName` EXACT/in-list filter、排序、分页起点、custom definitions 和限制。Admin 应复制这些 recipe，不另造场景表。下列配方按同一结构选择：

| 问题 | Dimensions | Metrics | Filter |
| --- | --- | --- | --- |
| 注册方式 | `customEvent:method` | `eventCount`, `totalUsers` | `eventName` EXACT `sign_up` |
| 内容访问类型 | `customEvent:page_type`, `customEvent:app_locale` | `eventCount`, `totalUsers` | `eventName` EXACT `page_view` |
| CTA 位置 | `customEvent:cta_id`, `customEvent:placement` | `eventCount`, `totalUsers` | `eventName` EXACT `cta_click` |
| 搜索结果桶 | `customEvent:search_scope`, `customEvent:result_count_bucket` | `eventCount`, `totalUsers` | `eventName` EXACT `site_search`；零结果率分母为同 scope/window 全部搜索事件数 |
| 商品列表曝光 | `itemListId`, `itemId` | `itemsViewedInList` | `eventName` EXACT `view_item_list` |
| 商品列表选择 | `itemListId`, `itemId` | `itemsClickedInList` | `eventName` EXACT `select_item`；只与相同日期/list/item 曝光比较 |
| 商品详情 | `itemId`, `itemName` | `itemsViewed` | `eventName` EXACT `view_item` |
| 交易购买趋势 | `date`（或 `yearWeek`/`yearMonth`） | `ecommercePurchases`, `grossPurchaseRevenue` | `eventName` EXACT `purchase`；不加 item 维度 |
| 购买商品构成 | `itemId`, `itemName` | `itemsPurchased`, `itemRevenue` | `eventName` EXACT `purchase`；分母是 item units |
| 退款趋势 | `date` | `eventCount`, `refundAmount` | `eventName` EXACT `refund`；refund 可对应此前日期的 purchase |
| 退款商品 | `itemId` | `itemRefundAmount` | `eventName` EXACT `refund`；仅当原始退款行可可靠分配时 |

`customEvent:<parameter>` 必须先在目标 Property 注册为 custom dimension。checkout 顺序、时间差和漏斗用户分母由 GA UI Funnel exploration 表达；Data API `runReport` 配方只统计事件/商品行活动，不表达顺序、同 item join 或转化率。提交请求前用 [Data API field schema](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) 的 metadata/`checkCompatibility` 核对 dimension/metric compatibility；GA 可能拒绝组合、阈值化、抽样、分页或延迟返回。不要通过把唯一 ID 加成维度来绕过限制。场景 recipe 是受限查询建议，不是访问凭据；Property ID 不是 Measurement ID，也不包含 OAuth token/API secret。

有顺序的 funnel 优先使用 GA UI 的 **Funnel exploration**；若由工具生成查询，Google 提供的 `runFunnelReport` 仍标注为 v1alpha，需对字段/API 版本做显式兼容和错误处理，不能把 v1beta `runReport` body 当 funnel 请求。官方：[Data API runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/basics)、[Funnel Report API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1alpha/properties/runFunnelReport)。

## 解释与验收检查

- 对比漏斗之前确认各步骤在同一 GA identity、同一日期范围、同一属性及同意模式下可见。
- GA 报告通常有处理延迟；实时报告与标准报告数字不要求一致。先看报告时间范围、事件最近到达和阈值提示。
- 若页面流量正常但服务端转化缺失，检查 checkout 是否保存 consented browser context、session 是否超窗、MP 请求是否接受、事件是否在正确 Property；HTTP 2xx 只证明传输端接受，不证明报告已经处理。
- 漏斗任一步有严格账务/关系约束时，回到业务数据库定义 cohort 和 join 条件；不要用 GA 用户去重来替代关系表。
- 每个产品的首次价值事件必须由业务团队定义其持久化事实、事件名、参数与验收示例，再纳入本场景。不得把一般点击升级成 activation。
