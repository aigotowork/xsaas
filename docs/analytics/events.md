---
schema: document
description: SaaS 模板 GA4 平台事件的语义、触发边界、字段白名单和重复规则
---

# 平台事件契约

> [文档地图](../README.md) · [领域入口](README.md)

本文定义模板层可复用的 GA4 事件语义，精确字段与接线状态由原生事件目录拥有。目录不表示当前部署已启用采集或事件已出现在任何 GA Property。具体业务项目可以关闭不适用的事件，或增加自己的价值事件；不得改变下表中同名平台事件的语义。

当前 16 种事件中有 14 种源码已接线，`view_item`、`site_search` 是产品扩展。定价卡片的 `view_item_list` 由真实可见曝光产生，`select_item` 表示商品入口选择，不保证 checkout 已选中同一商品；二者不冒充独立详情访问。生产者路径、能力前提和限制由 `catalog/events.ts` 统一声明，后台从它派生分类、计数与覆盖提示。配置就绪、源码接线和真实 GA 观察是三个不同状态。

## 共通规则

1. 使用 GA4 推荐事件名仅限语义完全相同的事件，例如 `sign_up`、`login`、`begin_checkout`、`purchase`、`refund`。其他事件使用稳定的 `snake_case` 名称，不随页面、团队或实验重命名。
2. 一个事件对应一个可验证的事实或用户动作。业务事件在持久化成功后产生；HTTP 200、toast、页面加载、webhook 到达或邮件发送尝试都不能代替业务成功条件。
3. 条件未满足时不发事件。关闭的功能不制造事件；读取配置、session hydration、重试、重复 webhook、后台查看不冒充用户行为。
4. 浏览器和服务端投影共用同一契约与字段白名单。同一业务事实只能有一个 GA 生产入口；不同时从客户端 click、Action 成功回调和 webhook 各报一次。
5. 重试使用应用侧稳定 source key 去重。GA 对任意自定义事件没有通用 exactly-once 保证；`purchase` 还必须使用稳定 `transaction_id`。
6. 未取得有效分析同意、未启用部署开关、没有允许的浏览器归因上下文或事件超出 GA 接受时间窗时，跳过 GA 投递。业务事实仍留在业务数据源。

### 允许的共通上下文

| 字段 | 用途 | 规则 |
| --- | --- | --- |
| `app_locale` | 低基数语言维度 | 只接受应用已支持的 locale；注册成 event-scoped custom dimension。 |
| `page_type` | 页面类型比较 | 由显式路由映射产生，例如 `marketing`、`pricing`、`docs`、`dashboard`；不发送任意路径标签。 |
| `client_id`、`session_id` | MP 的浏览器/会话关联元数据 | 仅从同意后的 tag 公开 get API 取得并有界验证；它们是投递元数据，不是业务参数。`session_id` 另受短时关联规则约束，不随 24h consent context 自动有效。不得解析 cookie 内部格式或伪造 ID。 |
| `user_id` | 首版不发送 | GA4 User-ID 需要单独隐私审查及稳定的非个人标识设计。不得发送账号主键、邮箱、邮箱 hash、workspace ID 或 token。 |
| `source_surface` | 应用内部诊断 | 默认不发给 GA。REST/MCP/provider/system 调用走业务审计、队列诊断或 tracing。 |

禁止发送姓名、邮箱、电话、地址、原始搜索词、输入/表单内容、自由文本、完整私有 URL、邀请/验证/重置 token、API key、workspace/team/user ID、Stripe 客户 ID、账单描述和可识别单个租户的标识。GA 参数及 item 字段不得承载个人信息。`user_id` 即使不可逆 hash，也不自动成为安全字段。

### 允许注册的自定义维度

只为真实查询需要的字段创建 event-scoped custom dimension，且名称必须来自原生目录：

| 参数 | 允许值 |
| --- | --- |
| `app_locale` | 已启用 locale 的短代码 |
| `page_type` | 平台路由分类的固定枚举 |
| `method` | GA 推荐的认证方式参数；固定为 `password`、`google`、`github`、`oidc`、`passkey`、`magic_link`、`invite` 等实际启用方式；通用 OIDC 不发送租户或提供方标识 |
| `cta_id` | 静态目录中的稳定动作标识 |
| `placement` | 固定位置枚举，例如 `header`、`hero`、`pricing`、`empty_state`、`docs` |
| `workspace_type` | 实际启用的固定 workspace 类型 |
| `member_role` | `owner`、`admin`、`member` 等实际启用的角色桶，不包含自定义角色文字 |
| `search_scope` | 固定内容域，例如 `docs`、`catalog` |
| `result_count_bucket` | `0`、`1_5`、`6_20`、`21_plus` 等桶，不发送原始数量也不发送 query |
| `subscription_status` | 仅 `subscription_status_changed` 使用的固定状态枚举 |

只传有界、经过允许表校验的值。新维度先证明至少有一个场景实际使用，并同时更新契约、场景、GA custom definitions 指引和单元测试。禁止任意 `metadata`、`properties` 或把业务对象 ID 临时加成维度。

## 平台事件

| 事件 | 业务语义与精确触发点 | 参数白名单 | 来源与重复规则 | Key event |
| --- | --- | --- | --- | --- |
| `page_view` | 首次获得同意后的当前页面，以及已提交的 pathname 导航；前进/后退也计一次。hash、筛选、排序、默认 `nuqs` 更新不计新页。 | GA 标准 `page_location`、`page_title`、`page_referrer`；平台 `app_locale`、`page_type`。私有路由使用不含对象 ID 的路由模板。 | 浏览器统一 collector。关闭 GA 自动 page view 与 History page change；一个路径变化只发一次。 | 否 |
| `cta_click` | 用户激活明确登记且有转化意图的 CTA；按钮禁用或点击处理失败时是否计数由场景定义，默认只记录已发起的动作，不代表后续业务成功。 | `cta_id`、`placement`；不读取文案、href、输入值或任意 DOM 属性。 | 浏览器事件委托读取显式 data attribute；只接受目录 ID。业务结果由另一个事实事件表达。 | 否 |
| `site_search` | 用户提交模板登记的站内搜索；自定义事件，不冒用需要 `search_term` 的 GA 推荐 `search`。 | `search_scope`、`result_count_bucket`；不发送 `search_term`。 | 搜索服务完成后按一次用户提交产生；自动补全/每击键不报。关闭 GA 自动站内搜索采集。 | 否 |
| `sign_up` | 原生注册或 OAuth 首次创建新账号的持久化事实成立。已有账号登录、OAuth 关联、Passkey 凭据录入和重试不是注册。 | GA 推荐参数 `method`，使用受控方式枚举；共通 `app_locale`。 | Auth 用户 insert 提交后产生；邮件/session 后续失败不撤销已提交注册。按新账号稳定 source key 去重。 | 建议：作为模板 key event；部署可关闭 |
| `login` | 既有账号的本次显式认证建立 session 成功。 | 受控 `method`、`app_locale`。 | 新账号注册不再附带一次 login；既有 Google 账号登录/关联后的显式 session 成功才计。session refresh、cookie 刷新、SSR 读取和 OAuth scope refresh 不算。按成功认证尝试 ID 去重。 | 否 |
| `email_verified` | 有效 token 或可信 provider verified-email claim 被接受，账号首次持久化进入 verified 状态。 | `app_locale`；如认证方式确实有分析价值，可带受控 `method`。 | 覆盖可信 provider 的已验证新账号、既有未验证账号首次转为 verified，以及 token 校验的首次状态转移；已验证账号登录和重放不重复。永不发送 token。 | 否 |
| `workspace_created` | 用户明确发起的 workspace 创建已提交并可用。 | `workspace_type`、`app_locale`。 | workspace 创建服务在首次持久化后产生；个人 workspace 自动 hydration/bootstrap 不算。workspace ID 只作应用内部去重键，不出现在 GA。 | 否 |
| `invite_sent` | 一条新邀请记录已提交。 | `workspace_type`、可选受控 `member_role`。 | 仅新 insert；已有 pending 邀请重发、unique collision、blocklist 拒绝不计。邮件发送成功与否是独立事实，不改变“邀请已建立”的含义。 | 否 |
| `invite_accepted` | 邀请 token 经验证且成员关系新建或 inactive membership 重新激活已提交。 | `workspace_type`、可选受控 `member_role`。 | 既有 active membership 的重复接受/冲突不计。GA 不接收 invite/workspace/member ID。 | 否 |
| `view_item_list` | 用户实际看到一组可购买的已发布方案或附加项，例如定价列表。 | GA ecommerce `item_list_id`（固定目录 ID）、`currency`、`items`。 | 列表真正显示后一次；SSR 预取和不可见列表不算。不要把价格表曝光标成详情 `view_item`。 | 否 |
| `view_item` | 用户实际看到一个可购买的已发布方案或附加项详情。 | GA ecommerce `items`：稳定 catalog `item_id`、安全目录 `item_name`、适用时 `item_category`、可确认时 `price`、`currency`。 | 仅在详情实际显示时发送。隐藏价格、列表曝光或 SSR 预取不造事件。 | 否 |
| `select_item` | 用户在方案列表中主动选择一个商品/方案。 | GA ecommerce `item_list_id`（固定目录 ID）及允许的 `items`。 | 真实交互一次；纯曝光不计。 | 否 |
| `begin_checkout` | 对有效商品创建可用的 checkout 流程，或用户被确实导航至 checkout；项目必须选定一种统一边界。失败创建、重复请求不计。 | GA ecommerce `currency`、`items`；只有计算可靠时才发 `value`。禁止发送 checkout URL、客户或订阅 ID。 | 优先由 checkout 服务在 provider session 成功创建后产生；客户端导航事件不能与服务端事实双报。按一次 checkout 尝试的稳定 source key 去重。 | 否 |
| `purchase` | 正向金额已确认支付，且映射到唯一经济交易。仅创建 checkout、invoice 生成、pending、零金额 invoice 或 grant 发放不算购买。 | GA ecommerce `transaction_id`、`currency`、`items`；可可靠对账时发送 `value`、`tax`、`coupon`。Items 使用安全 catalog ID/name、price、quantity。 | 支付事实投影产生。`transaction_id` 使用稳定 invoice/charge/checkout payment 的规范交易身份，不用 webhook event ID。将同一 invoice 多条商品行按规范交易归并；同一交易只发一次。部分退款不改写原 purchase。 | 建议：作为模板 key event；上线前验证交易聚合与去重 |
| `refund` | 实际退款已确认，不是 dispute、拒付、取消订阅、返还权益或退款申请。 | GA ecommerce `transaction_id`、`currency`、可得时退款 `value` 和对应 `items`。 | 退款事实产生并引用原 purchase 的同一 transaction ID。按退款事实键去重；不得把一笔 invoice 的每条 line 或 webhook 重试各算一次。 | 否 |
| `subscription_status_changed` | 订阅的实际状态发生一次有效转移，例如 `active`、`past_due`、`canceled`、`ended`；仅配置 cancel-at-period-end 不等同于已经 ended。 | `subscription_status`、安全 catalog `item_id`。 | 已确认账单/订阅服务状态转移产生；provider 事件重放、读取快照和计划中的未来状态不重复。订阅 ID 不出 GA。 | 否 |

### 事件资格与支付细节

- 浏览器事件必须经过统一同意门和部署总开关。服务端事件只可用由同意浏览器流程建立、未过期且尚未撤回的最小归因上下文；没有上下文时跳过 GA，不用合成 `client_id` 补数。
- 不发送用户 ID 是首版默认。GA 使用 `client_id` 观察已同意设备/浏览器用户；跨设备身份合并不在首版目标内。
- `selectAnalyticsSessionId` 是唯一 session 关联规则：在资格成立后，仅对可信 `web` 事实、捕获时间 ≤ 原始事实时间 ≤ 发送时间、且发送时间距捕获不超过 5 分钟时带 `session_id`；这是保守应用预算，不证明 GA 的 idle session 仍活跃。全部 `provider` 事实及延迟发送省略 session，可保留仍有效且同意的 `client_id`；不刷新原始时间、不伪造 engagement，不能将 checkout session 沿用到续费。provider purchase 的 session channel 归因可能缺失。
- `currency` 使用目录中支持的 ISO 4217 大写货币代码；commerce mapper 从显式 minor-unit exponent 转为 GA ecommerce 主要货币单位。`value` 以对账后的净商品行金额为准，折扣一致反映在 item price；适用税额单独用 `tax`。未能证明商品净额 + 税与实收吻合时省略 `value`、`tax`、`coupon` 和 item `price`，不能拿标价、grant 数量或账单 subtotal 冒充实收。
- 电商 `transaction_id` 使用固定部署/商户别名加 canonical invoice、payment intent、charge 或 checkout payment 身份；在一个 Property 中稳定且不含个人信息。绝不使用 webhook event ID、Stripe account/customer ID。Stripe invoice 的完整多行按 line identity 去重并归并成一笔 purchase；缺行或支付非正数时不发。
- 退款仅依据实际退款事实。Dispute/chargeback、subscription cancellation、撤销权益是不同领域状态，不伪装成 GA `refund`。
- `subscription_status_changed` 只表示生命周期状态，GA 中的 `purchase` 才表示本次真实收款。续费如果有新的已确认支付且形成独立交易，可以有新的 `purchase`；无收款的状态变化不能生成 revenue。
- `sign_up` 与 `purchase` 是模板建议的两个 key event。GA 中 key event 是属性级管理配置，不是事件参数；业务项目可以依实际目标调整，不能因此改变事件语义。
- Auth/workspace 的 source-before-outbox 缺口允许 best-effort：持久化事实未保留可信 method/surface/browser 关联时，不能扫描后猜值补发。精确全量账号/成员事实仍在 D1；GA 不保证同等完整性。

## 明确不进入 GA 的数据

| 数据/动作 | 使用系统 |
| --- | --- |
| API/MCP 调用、API key、tool 名称/参数、响应码 | API usage、审计、tracing、成本计量；不混入网页会话和 GA 页面转化 |
| 发送/送达/打开邮件、退信、通知点击 | 邮件/通知事件与后台诊断；打开像素受隐私保护影响，也不代表用户意图 |
| 登录失败、权限拒绝、风控、封禁、validation 错误、队列错误 | 安全审计、日志、tracing、运维报表；不把敏感失败细节暴露给广告/分析属性 |
| D1/Stripe 完整付款、MRR、续费、退款账本 | 业务账本和账单后台；GA 只呈现已同意且成功投递的人群趋势 |
| 后台管理员操作、支持查阅和内部测试 | 后台审计和专用测试 Property；不与真实产品访问混合 |
| 任意用户生成内容、全文搜索词、完整 URL query | 业务数据库或不采集；仅当产品做过单独隐私评估、字段白名单和场景批准后才能提出例外 |

## 发布前配置

原生事件目录 `packages/saas-server/src/modules/analytics/catalog/events.ts` 是事件名、来源、精确字段 allowlist、推荐/key-event 标记及 custom dimension 的 runtime source；`packages/saas-server/src/modules/analytics/contracts.ts` 提供受限 payload 和可信 catalog policy 类型。目录校验拒绝未知字段和不匹配的动态值，不能透传 metadata。`sign_up` 和 `purchase` 是 key event 建议，不是 event parameter。

在对应 GA4 Property 中逐一确认事件名称，再于 **Admin → Data display → Custom definitions** 注册确需查询的 event parameter。未注册自定义维度时，事件仍可能计数，不能假定字段可用于标准探索或 Data API。只在 GA 属性级将 `sign_up`、`purchase` 标为 key event；验证完成前不要靠测试 Property 污染正式 Property。

事件名称、字段或触发事实发生变化时，先更新本文件和[场景目录](scenarios.md)，再更新原生 contracts、producer 映射、GA custom definitions 清单和相应单元测试。事件名是报表契约，不用随手重命名来修 UI 标签。
