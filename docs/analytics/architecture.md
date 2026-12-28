# 采集与投递架构

> [文档地图](../README.md) · [领域入口](README.md)

这是[平台分析](README.md)已接入的模块关系；各生产者覆盖与未验收项见入口及[任务记录](../../.controller/analytics/delivery.md)。保持现有 Vinext + Cloudflare Workers 单体部署，不增加分析微服务、通用事件总线或多 Provider 插件系统。

## 职责与依赖

服务实例与能力入口见[原生模块说明](../../packages/saas-server/src/modules/analytics/README.md)。`createAnalyticsService` 依赖显式 store、queue、transport、config、clock、hash 和 claim identity；应用选择D1与MP适配器。账号/workspace与commerce生产者只消费 `AnalyticsEvents`、`AnalyticsContexts`，来源恢复另接只读事实、provider和TTL cursor能力。构造器无I/O，无领域到application的反向导入；Web cookie/session读取与sync/revoke action在应用边界。纯catalog、eligibility、consent与浏览器入口不导出服务端实现。

```mermaid
flowchart LR
    Navigation[导航提交与已声明交互] --> Browser[浏览器分析组件]
    Browser --> Gate[同意与采集范围判定]
    Gate --> Tag[Google tag]
    Tag --> GA[GA4]
    Identity[认证与同意后的归因上下文] --> Context[业务记录关联]
    Entrypoints[Actions / REST / MCP / Webhook] --> Services[已有业务服务]
    Services --> Facts[D1 已确认事实或原子事件记录]
    Context --> Facts
    Facts --> Projection[分析投影与投递记录]
    Projection --> Queue[现有队列与恢复调度]
    Queue --> Sender[Measurement Protocol 适配器]
    Sender --> GA
    Catalog[事件与场景目录] --> Browser
    Catalog --> Projection
    Catalog --> Admin[后台分析场景]
    Resources[外部资源中心] --> Admin
```

箭头表示数据提供或调用。业务模块拥有成功条件和持久化事实，分析模块拥有资格判定、允许字段、GA 映射、场景和投递状态。后台先校验 live admin，再组合配置诊断、静态场景与安全资源 DTO；不读取密钥，不代理 GA 登录。

原生事件／场景契约、纯规则和 server-only 投递位于 `packages/saas-server/src/modules/analytics/`；浏览器入口在 `apps/starter/host/src/app/[locale]/_components/runtime/analytics/`；归因输入校验在 `packages/saas-server/src/contracts/schemas/analytics-context.schema.ts`；后台在本地化的 `admin/analytics` 路由。浏览器模块不导入 `server-only`、Cloudflare binding、Google API Secret 或数据库；业务服务只调用已发布的 producer 接口。

## 浏览器统一采集

当前浏览器代码已接通：[RootShell](../../apps/starter/host/src/app/[locale]/_components/runtime/root-shell.tsx) 仅追加一个 [Analytics](../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/analytics.tsx) 入口，组合 config task 的同意偏好界面和 [collector](../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/browser/collector.tsx)。RootShell 保留 RSC，既有推广移除结果不变；不从服务端渲染、middleware 或预取请求发送访问事件。无新增 SDK/GTM/第三方安装入口。

[运行时](../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts) 消费 `PublicConfig.analytics.enabled/measurementId` 和 consent store：部署允许、合法 Measurement ID、`granted` 及 revision 同时存在才插入官方 `gtag.js`。浏览器可以在缺少 MP secret 时工作，secret 从不进入浏览器。加载前先设置固定的 `page_location/page_title/page_referrer`，然后 `config(send_page_view:false)`，避免隐式 `first_visit/session_start` 使用原始 URL、文档标题或验证 token。脚本请求自身设 `referrerPolicy=no-referrer`。

Google tag 命令入口遵循官方 `gtag()` 的 Arguments 对象队列形态；不能用普通 rest 数组替代，否则官方运行时会将其分到另一种消息处理路径。tag 的本地加载状态仅用于控制何时提交命令，不证明 Google 已处理事件。

**Property 运维前置条件：** 在 GA Admin → Data streams → Web → Enhanced measurement 关闭自动 History page changes，以及表单、站内搜索、外链、下载、滚动、视频等自动采集；移除重复的 GTM/GA 安装。客户端 `send_page_view:false` 关闭 config 首屏访问，不能代替 Property 的增强衡量设置。该外部设置及隐式事件实际 payload 由 integration 在专用测试 Property 验收，源码不声称已远程设置成功。

[导航策略](../../packages/saas-server/src/modules/analytics/browser/navigation.ts) 只使用项目的 `usePathname` 提交结果。已读 Vinext 1.3.0 的 `getPathnameSnapshot/syncCommittedUrlStateFromLocation`：快照由导航提交更新；collector 不补丁化 History，不监听预取/点击来猜导航。相同 pathname 的 hash、筛选/排序和 `nuqs` 更新不计新访问；A→B→A 计三次，effect 重跑保留同一游标。tag 加载期间最多保留八个已同意、已校验的访问，保留首次及最新访问；溢出可丢弃中间访问，不缓冲 CTA。撤回全部丢弃，不补报拒绝期间行为。

当前允许页面来自静态公共路由/博客列表、`/docs` 与 `/docs/api`、已存在 auth 页面，以及明确列出的 dashboard/settings 模板。私有 workspace 路径只发 `[workspace]` 模板和固定标题；账号、slug、query/hash 均不出网。动态博客/文档、admin 和未知路径没有批准的公开内容目录，暂不计访问，已有 tag 在这些路径暂停。所有位置从安全 canonical origin 与项目 `getPathname` 本地化函数组合；HTTP/无效 policy 拒绝采集。不读取 `document.title` 或任意 DOM 文案。

首次外部 referrer 仅保留精确登记的 HTTPS origin：Google `.com/.ca/.co.uk`、Bing、DuckDuckGo、Yahoo search、GitHub；路径、query、fragment、凭据均不保留，任意未知/private subdomain 不接受。后续 referrer 是上一已提交的安全页面，首次没有可接受来源时显式设空字符串。原生 allowlist 见导航策略的 `BROWSER_REFERRER_ORIGINS`。首版不读取/转发 UTM、广告参数或自由文本 campaign 字段，因此来源覆盖是**部分归因**，不能据此宣称完整的 session-channel/campaign 分析。

CTA 通过 document capture 的一次原生 `click` 委托处理；`closest` 支持图标/嵌套元素，键盘沿用浏览器 click，Next/Vinext Link 的 `preventDefault` 不会漏掉正常激活。仅接受 enabled、trusted、主键激活的原生 anchor/button，只读取 `data-analytics-cta` 和 `data-analytics-placement`，值必须通过共享 `createAnalyticsEvent` 目录；不读取 href、文案、输入值或任意 dataset。现有首页 demo 登录、定价免费注册/销售联系、注册页密码/Passkey 入口已追加声明属性；购买结果仍由服务端事实产生。将新 CTA 的两个受控属性放到实际交互 DOM 即可，不加逐页监听。

定价页复用服务端 `commerceAnalyticsPolicy` 与安全商品目录，将可购买商品投影交给 `PricingAnalyticsCard`。卡片实际进入可见 viewport 时，每个 mounted 商品载荷最多报告一次 `view_item_list`；可信原生商品入口激活报告 `select_item`。免费、不可购买、未映射商品和不支持币种不报告；选择只代表前往账单的商品入口，不保证 checkout 已选中同一商品。

商品观察通过 [reporting](../../packages/saas-server/src/modules/analytics/browser/reporting.ts) 交给唯一 collector，发送前重新检查当前同意、配置、tag、页面可见性及 `/pricing` 安全路由，再使用共用目录验证参数。collector 就绪时只重查当前可见商品，不缓存或回补历史点击，不另装 tag。业务组件不直接使用 Google SDK。

内容搜索没有明确的“用户提交且完成”回调，因此 `site_search` 保留为产品扩展；现有 debounce/autocomplete 不作为提交。模板也没有独立商品详情页，不用列表曝光冒充 `view_item`。动态内容 catalog 和产品首次价值由业务 owner 提供真实契约。

归因只调用 tag 的公开 `get(client_id/session_id)`；不解析 Google cookie。上下文使用 server peer 的 bounded sync/revoke actions，token 为浏览器随机 capability，账号身份由服务端 session 提供。匿名→首次登录保留同一 token 并重同步，可信 auth 服务先将匿名上下文 CAS 绑定至已认证账号，保证已提交注册/login 不被 hydration 撤销；换账号/登出则撤回旧 token。账号变化不重置访问游标或重装 tag。服务端拒绝旧 token 时最多以新 token 重试一次，失败不影响业务。

撤回同步禁止后续发送，清空访问缓冲、取消 get 回调、移除 loader，设置当前 stream 的 `ga-disable` 并清除本 collector 创建的 host-only `/` 路径 `_ga` 与当前 `_ga_<stream>` cookie；不清除其他应用 cookie。已载入的官方 runtime 可在下次明确授权后复用，避免重复安装。deny/unknown/off 的初始文档也会作一次本地清理及 cookie-backed server revoke（隐私清理 action，不是 Google ping）；无 token 时服务端安全 no-op。已经发出的网络请求及 Google 历史数据不由撤回逆转。

## 身份、同意与归因

| 上下文 | 规则 |
| --- | --- |
| `client_id` | 取得用户同意后从 Google tag 的公开 `get` 接口获取；不解析其内部 cookie 格式，不自行伪造浏览器身份 |
| `session_id` | 同样从 tag 获取，只用于适用的当前会话；不能把结账会话沿用到下个月续费 |
| `user_id` | 首版不发送。跨设备分析需要独立隐私审查及稳定非个人标识设计；绝不使用邮箱或其 hash |
| workspace | 服务端授权后的目标身份用于内部关联；GA 仅发 `workspace_type` 等低基数属性，首版不发 workspace ID |
| `source_surface` | 由可信入口显式提供 `web/rest/mcp/provider/system`；机器客户端的名称、工具参数不作为自由文本上报 |
| 同意 | 初始 unknown 与 denied 均不加载 tag、不发分析事件；用户可选择并撤回，功能开关不代替同意 |

采用 basic consent 行为；第一版不发送拒绝状态下的无 cookie ping，不用服务端绕过浏览器拒绝或阻挡。浏览器传来的归因上下文有界校验，仅用于分析关联，不证明账号、金额、角色或权限。缺上下文时业务继续，关键事实保存在业务侧，GA 投递可标记 `skipped_no_browser_context`。

同意由本地化适配器管理，初始为 `unknown`；用户可明确授权、拒绝和撤回。它与 GA 功能开关分开，首版只在浏览器保留偏好，不自动跨设备同步。已同意浏览器通过有界 action 同步短期归因上下文及 consent revision；服务端发送前重查有效性，撤回使待发上下文失效。全页刷新后新 token 成功同步时，服务端撤销旧 cookie token，避免旧待发事实被悬挂。没有有效上下文、登录后换账号或跨设备时不合成标识、不补发 GA。

首版不发送 GA `user_id`。登录/登出只影响应用内部关联状态；不把账号 ID 同步给 Google。撤回停止加载/发送并清理本方分析 cookie 和待投递分析上下文；已发送到 Google 的历史删除属于单独的数据删除流程，不能声称撤回会自动删除历史。业务账本按所属领域规则保留。

不缓存 tag 尚未就绪时的全量点击：只允许小型、有界、内存中的临时缓冲，撤回即清空，不追溯补报拒绝期间的行为。账号同意写入、归因绑定使用已有 actionClient + 有界 schema；REST/MCP 无浏览器请求作用域，不能调用 `cookies()` 或 `headers()` 获取上下文。

归因的身份解析与上下文校验分开：普通 Web Action 通过 [浏览器装配](../../packages/saas-server/src/composition/analytics/index.ts) 读取现有 cookie session，再把已解析的身份交给 [上下文读取器](../../packages/saas-server/src/composition/analytics/request-attribution.ts)；已知身份的 contract operation 和 native auth hook 直接提供 `userId`，匿名使用显式 `null`。原生 auth 只取得 [service/producer 装配](../../packages/saas-server/src/composition/analytics/service.ts) 和显式 header lookup，不引入 Action 的 session reader。native hook 只使用原生请求 headers，不假设其拥有 App Router 请求作用域；机器入口不调用 Action 适配器。

## 业务事实与可靠投递

关键事件在业务成功的持久化边界产生，不在统一 `onSuccess`、UI toast 或 HTTP 200 后猜测。注册来自原生密码／OAuth 新账号的用户 insert；后续邮件／session 失败不撤销已提交事实。已有账号关联／再次登录和 Passkey 凭据录入不能算新注册。工作区准备只报告本次首次创建，普通 hydration 不算登录或采用。

账单优先投影已有持久事实：[`processPaymentFact`](../../packages/saas-server/src/modules/billing/commerce/payments.ts) 通过 payments Repo 接纳支付事实，由 [`commitBillingChange`](../../packages/saas-server/src/modules/billing/repository/events.ts) 将事实与审计事件原子提交；分析恢复经 [Billing 来源读取](../../packages/saas-server/src/modules/billing/repository/analytics-sources.ts) 获取已提交的支付与结账记录，复用真实收款与去重语义。不能把每条 `payment.paid` webhook 事件直接当一笔 GA purchase；投影先按经济交易归并项目行与重复来源，再生成一次购买。既有 legacy subscription 路径也要有明确接线或能力缺口，不只覆盖新商品目录。

优先复用已持久化的领域事实：native commerce 从 D1 payment facts 和可信 provider 收据投影；账号、workspace、邀请在所属服务的已确认成功边界发出。分析 outbox 在业务提交后写入；投影或入队失败不改变业务结果。当前有界调度可恢复待发 outbox 与部分 native commerce source facts；账号、工作区及无法从旧事实重建 method／原浏览器归因的分支仍是 best-effort，不能泛称全部事实可恢复。source key 与本地唯一索引去重，不把仅用于 GA 的行塞进业务核心 batch。需要审计级完整性的事实仍由业务领域负责。

投递流程：

1. 已提交事实投影为待投递记录，保存原始发生时间、允许字段、来源键、同意关联与映射版本；source 扫描可以重建未完成的投影。
2. post-commit 入队只携带投递记录 ID；outbox/入队失败各自隔离，恢复调度扫描有界待处理记录及已接线的 native commerce sources，不重新执行业务。
3. consumer 按同意与时间窗口判定 eligible/skip，使用有期限的 claim 防止并发发送；构造 GA payload 后 `fetch`，设置超时和有界重试。
4. HTTP 接受记 `transport_accepted`；超时等不确定响应记 `outcome_unknown`，按相同事件身份恢复。永久 schema 错误不无限重试。
5. 诊断展示 pending、retry、transport accepted、unknown、skipped、expired。只有独立 GA 报表核对才能证明已观察到数据，不能把 HTTP 2xx 称为“GA 入库成功”。

本地源键/投递唯一索引去重，`purchase` 另使用稳定 `transaction_id`。GA 对任意自定义事件没有可依赖的通用 exactly-once 保证；远端接受后本地标记丢失仍可能重发。`refund` 也不能套用购买去重保证。报表用于趋势，财务精确值仍由账本提供。

初始运维预算（实现时为模块顶部具名常量）：归因上下文最长 24 小时；关键事件 GA 重试最长 72 小时且受当时 MP 规则约束；普通分析诊断保留 7 天、投递去重收据保留 30 天。停止使用过期会话；事件超窗明确 expired，不改发生时间伪装成实时。source 恢复只读取其领域允许保留的事实，不能为分析延长或缩短业务账本保留。新增保留规则有有界定期 sweep，既有超限数据也进入扫描；不把 KV 当永久事件仓库，每个 KV put 有明确 TTL。清理不能使旧 webhook 重新变成新 GA 交易。

## 配置与隔离

| 输入 | 目标语义 | 可见范围 |
| --- | --- | --- |
| 已有 `GOOGLE_ANALYTICS_PROPERTY_ID` | 运维/报表 Property 数字 ID，沿用 `config.resources.analyticsPropertyId` | 已授权管理员；不代表启用采集 |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | Web stream 的 `G-...` 标识 | 统一配置的显式浏览器投影 |
| `GOOGLE_ANALYTICS_API_SECRET` | 同一 Web stream 的 MP secret | Worker secret；不进入浏览器、后台 DTO、队列消息或日志 |
| `FEATURE_ANALYTICS_ENABLED` | 部署采集总开关，默认 false | 安全 public projection 与 server guard |

上述变量已进入原生 config 定义与 `apps/starter/host/.env.example`；Measurement ID 与 Property ID 不能互推。Secret 与 Measurement ID 是否匹配仍须在专用测试 Property 验证。browser-only 与 server-delivery 就绪分别诊断，缺少 secret 不阻止已授权的浏览器采集。首版没有 D1 运营开关或 GA 报表读取凭据。

setup 从同一 metadata 选择可同步的普通变量，MP secret 只给手动 Worker Secret 引导；数字 Property ID 校验由配置与 external-resources 共用。改项目名初始化时复用既有资源 reset，清除继承的流／Property／本地 secret，并将开关设为 false；同项目重跑保留配置。具体操作及同名 fork 限制见[配置指南](setup.md)。

Measurement Protocol 的 secret 按官方协议放在请求 query 中。应用不记录该 URL 或 fetch 错误；`apps/starter/host/wrangler.jsonc` 同时启用 `observability.redact_query_string`，使运行时日志／trace 去除 URL query。当前 Wrangler schema 已支持该配置；生成部署配置和专用测试 trace 的远端表现仍需统一验收，不能仅凭本地单测声称云端已脱敏。

开发、预览和测试默认不采集；独立产品独立 Property，测试使用独立测试 Property，不能只依靠环境参数过滤污染。配置接入复用 definitions/resolver/public projection/env example generator；Wrangler primitive/typegen 和一次迁移统一归集成人，子任务不自行生成、应用或部署。`apps/starter/host/worker-entrypoint.ts` 保持惰性加载，浏览器 SDK 和报表目录不能进入 Worker 热路径。

## 依据与待验证点

2026-11-01 阅读了 [SPA 测量](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications)、[Next.js 第三方库](https://nextjs.org/docs/app/guides/third-party-libraries)、[MP 概览](https://developers.google.com/analytics/devguides/collection/protocol/ga4)、[发送事件](https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events)、[MP 验证](https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events)。Google 将 MP 定位为 tag 的补充；特定会话关联受时间窗口限制，原始时间允许回溯的窗口也有限。验证端点不写入报表，也不验证所有凭据。

仍需实施验证：Vinext 下 tag 加载和导航时序、流式标题、同意撤回与跨账号、GA 维度兼容、MP 的真实归因与 report observation。无需真实 GA 凭据即可完成代码和本地定向测试；真实 Property 配置与观测是独立验收，不由本设计自动创建云资源。
