# External resources

本模块的场景与职责见[领域模型](../../../../../docs/external-resources.md)，字段唯一来源为[contracts.ts](contracts.ts)。[index.ts](index.ts) 是浏览器安全的公开入口，`resolveExternalResources`、`selectExternalResources`、`buildStripeObjectLink` 接收显式契约输入；[resolve.ts](resolve.ts) 实现纯解析：解析显式安全输入、按 area 选择目录、根据原始 ProviderScope 创建 Stripe 对象动作。无 env、Cloudflare capability、网络、数据库、框架请求状态或全局配置依赖。

[directory.ts](directory.ts) 唯一拥有服务分类、模块关系和配置项名称；[cloudflare.ts](cloudflare.ts) 拥有 Cloudflare 定位与 KV 别名合并；[stripe.ts](stripe.ts) 拥有 Stripe 账户/模式/对象规则。metadata 工具只投影安全事实，不重复执行 KV 归并。相同 namespace ID（十六进制大小写归一）合并并保留全部绑定；缺失/非法 ID 的条目各自保留，不能凭绑定名猜测同一资源。

所有固定平台地址均使用 HTTPS。标识按所属平台语法检查，不修剪后猜测；URL 参数按位置编码。`scope=service` 表示平台/账户产品或搜索入口，`missingKeys` 表示定位参数缺失或非法，不代表凭据、功能或远端服务故障。未提供 D1/KV/R2/Queue 实例时保留目录说明及缺项；Images/Email Sending 仅有对应 Wrangler binding 才列出；Email Routing 需要明确 zone，仍只表示可运维的产品入口，不声称应用已接入路由。目录不读取功能开关，也不由开关删除历史 Stripe 入口。

定位规则与依据（2026-11-01；只核实公开文档/工具来源，不登录外部平台确认权限或资源存在）：

| 服务 | 规则与公开依据 |
| --- | --- |
| Cloudflare Worker | 账户 + Wrangler name；[Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) 的 Workers & Pages 控制台导航。Worker 路径只使用显式名称，不由项目品牌派生。 |
| Cloudflare DNS | 账户 + 显式 zone ID，或 Wrangler `zone_name`；不从 Worker hostname/站点 URL 截取注册域。无 zone 回网站列表。 |
| D1 / KV | 账户 + D1 UUID / namespace 的 32 位十六进制 ID；[D1](https://developers.cloudflare.com/d1/get-started/) 和 [KV](https://developers.cloudflare.com/kv/get-started/) 提供 `workers/d1`、`workers/kv/namespaces` 产品入口。 |
| R2 | 账户 + 桶名 + [已知 jurisdiction](https://developers.cloudflare.com/r2/reference/data-location/) 定位 `r2/<jurisdiction>/buckets/<name>`；default/eu/us/fedramp 保留原区域，未知区域回产品入口。当前认证控制台加载的 routes 定义已核实，项目default桶已实际打开，EU路径命中区域桶页面；当前账号无EU桶，不声称实际验证所有区域资源/权限。 |
| Queues | setup 复用官方 [List Queues API](https://developers.cloudflare.com/api/resources/queues/methods/list/) 响应，将绑定引用的 accountId/name/id 写入 `vars.CLOUDFLARE_QUEUE_IDS`。构建只投影所选账户/队列名的唯一记录，resolver 再校验；缺项为实际配置键 `CLOUDFLARE_QUEUE_IDS`。当前认证控制台列表给出并实际点开 `workers/queues/<id>`，进入默认metrics页；fallback 为 `workers/queues`。旧根级 `queues` 路由已实际证实404，不再使用。 |
| Images / Email | 账户范围产品入口；[Images](https://developers.cloudflare.com/images/manage-images/)、[Email Routing](https://developers.cloudflare.com/email-routing/setup/email-routing-addresses/)，[现有邮件常量](../email/constants.ts) 和 setup 的 Email Sending 入口。2026-11-01 实际取得的 Email Routing 官方页面包含 `https://dash.cloudflare.com/?to=/:account/email-service/routing`，此账户产品入口与 zone 级路由配置详情不同；未验证直接路径的重定向行为。不得由 email binding 推断发信域/路由配置。 |
| Turnstile | 账户 + 显式 Site Key；[Turnstile 入门](https://developers.cloudflare.com/turnstile/get-started/)。无 Site Key 回产品入口，不读取 secret。 |
| Stripe | [Dashboard](https://docs.stripe.com/dashboard/basics) 的账户产品目录与 [Search](https://docs.stripe.com/dashboard/search) 的完整对象 ID 查询。通过已安装 `stripe docs` 阅读。链接显式包含记录账户，test 使用 `/test`；product/price/customer/subscription/invoice/paymentIntent 使用对应详情路径。Checkout Session 使用 `search?query=<完整cs_ID>`，scope=service；拒绝 `cs_test` 与 live scope 等冲突。未使用当前部署账户兜底。 |
| GA | [查找 Property ID](https://support.google.com/analytics/answer/12270356)；仅数字 Property ID 可定位 `#/p<ID>/reports/intelligenthome`，不接受 `G-...` Measurement ID。配置目录不代表已实现采集。 |
| Search Console | [资源类型](https://support.google.com/webmasters/answer/34592)：保留完整 `sc-domain:...` 或 HTTP(S) URL 前缀，作为 `resource_id` 参数编码；有效资源目标为 `/search-console/performance/search-analytics`、action=`performance`；缺项回 `/search-console`、action=`overview`。拒绝凭据、控制字符和 fragment，不从站点域名推断。 |
| Google OAuth | [OAuth 客户端管理](https://console.cloud.google.com/auth/clients)，与[已有 setup 路径](../../../../tooling/src/setup/integrations.ts) 一致，项目 ID 仅通过 `project` 参数传入；不由 OAuth client ID 推断。 |
| GitHub | 显式 `OWNER/REPO` 对应[仓库](https://docs.github.com/en/repositories)的 overview/actions/settings；逐段编码，拒绝任意 URL、路径遍历和 query，不回退模板源码仓库。 |

翻译消费者使用契约既有 `kind` 与 `action.id`，不生成任意动作文案。目前目录发出 overview/prices/webhooks/reports/performance/credentials/actions/settings；`logs` 留在既有契约中，未发出未经确认的日志深链。目标名称、绑定名、配置变量名和 missingKeys 为技术标识，不翻译为运行健康结论。

定向验证：[resolve.test.ts](resolve.test.ts) 覆盖新项目名称、缺项与非法输入、固定 origin、完整 Search Console 编码、KV 归并、区域桶安全回退、绑定存在条件、账户/模式/对象前缀以及历史 scope。整体配置接线、管理员授权、翻译、浏览器与全仓检查由[整合任务](../../../../../.controller/external-resources/tasks/integration.md)拥有。

[应用组装](../../../../saas-cloudflare/src/composition/external-resources.ts)拥有服务端配置投影和 React request cache，页面/组件在授权后读取。领域模块不读取当前部署，不保留运行时实例；纯函数已满足依赖隔离，无需 Service 工厂。原生 `ProviderScope` 通过 Billing 的公开类型复用，历史对象绝不使用当前部署账户兜底。

当前 Stripe 导航可接受组装层只读识别的 `credentialAccountId`，优先定位该账户；`stripeIdentity` 保留来源、显式预期账户/模式和冲突判断，不写回配置。模式仍由组装层的密钥推导配置提供，Account API 不证明模式。通用 `getExternalResources` 不访问网络；`getExternalResourcesWithStripeIdentity` 仅供 billing 快捷入口与完整目录使用，React request cache 复用读取，账户请求 1.5 秒且禁重试，失败回退到配置/平台入口并标记未凭据核实。既有 Commerce 计费准入校验与历史对象链接不受此导航发现影响。
