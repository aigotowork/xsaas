# 外部资源中心

> [文档地图](README.md) · [领域入口](README.md)

本模块让平台管理员理解项目依赖、定位当前部署的外部资源，并从业务对象直接进入所属平台。用户已授权[提案](../.controller/external-resources/proposal.md)及实施；交付证据由[整合任务](../.controller/external-resources/tasks/integration.md)维护。本文拥有场景与架构语义，精确字段由[原生契约](../packages/saas-server/src/modules/external-resources/contracts.ts)拥有。

## 场景与范围

| 场景 | 完成条件 | 决定性分支 |
| --- | --- | --- |
| 查找项目依赖 | 管理员进入 `/admin/resources`，搜索或按平台/用途筛选，理解用途并打开目标 | 缺资源参数时标明平台级入口及缺项；不生成看似精确的错误链接 |
| 理解并完成配置 | 配置页关联同一资源定义，能查看服务说明和入口 | 配置不存在不等于服务故障；相关配置项可定位 |
| 在模块中继续运维 | 计费、SEO、邮件、数据库、存储、调度、身份等已有模块按相关性呈现同源快捷入口 | 已关闭功能仍可能有历史资源需要查看 |
| 调查历史计费记录 | 按记录保存的 Stripe 账户、模式和对象类型生成链接 | 当前部署配置变更不得改变历史对象链接；缺对象时不猜测 |
| 从模板建立新项目 | 复用当前部署的配置、Wrangler 名称/ID 和业务记录 | 不硬编码模板名称、域名、商品或资源 ID |

第一版覆盖 Cloudflare Worker/DNS/D1/KV/R2/Queues/Images/邮件/Turnstile、Stripe、Google Analytics/Search Console/OAuth 和 GitHub。仅提供平台管理员可读的目录和外链，不代理平台登录，不创建/修改云资源，不做遥测、权限探测、健康巡检、任意 URL 编辑或多项目资产管理。Google 报表定位配置不代表已实现 GA 采集。

## 概念与事实所有权

- **服务**：平台提供的能力及本项目使用目的；静态说明和翻译由资源目录拥有。
- **资源实例**：当前部署实际引用的账户、资源 ID/名称及绑定；来自配置/构建元数据。一个 KV namespace 的多个绑定由纯资源解析器合并成一个实例，构建适配器保留其原始绑定条目。
- **入口**：对资源的具体查看用途；统一链接规则生成。`resource` 表示参数足以定位资源，`service` 表示只能打开产品/平台范围。`missingKeys` 描述定位缺项，不证明运行失败。
- **业务对象入口**：调用方提供记录保存的 Stripe scope 与对象身份，生成函数不读取当前环境作为兜底。

| 事实 | 唯一来源 |
| --- | --- |
| 变量、校验、敏感性、运行时配置 | `apps/starter/config/`，沿用既有服务端读取与安全投影边界 |
| Cloudflare 绑定、ID、名称 | 构建工具读取当前选择的 Wrangler 配置并显式挑选允许字段；运行时不导入整个文件 |
| Stripe 账户/模式与价格 | 既有计费配置；历史对象以记录的 provider scope 为准 |
| Google 项目/GA 属性/Search Console 资源/GitHub 仓库 | 明确声明的可选运维配置；已有来源可派生时优先复用 |
| 描述、分类、模块关系、控制台 URL 规则 | `packages/saas-server/src/modules/external-resources/` |
| 远端健康、登录权限、实际投递/采集结果 | 既有领域诊断或外部平台；资源模块不推断 |

## 架构与接口

```mermaid
flowchart TD
  Config[配置 server 入口] --> Server[资源 server 适配器]
  Wrangler[Wrangler 构建元数据] --> Server
  Server --> Resolver[纯资源解析与 URL 规则]
  Directory[服务说明与分类] --> Resolver
  Resolver --> DTO[仅含允许字段的资源 DTO]
  DTO --> Center[资源中心]
  DTO --> Context[配置说明与模块快捷入口]
  Record[历史业务对象 scope 与 ID] --> ObjectLink[纯 Stripe 对象链接函数]
  ObjectLink --> Billing[记录详情快捷入口]
```

`contracts.ts` 是唯一类型契约；公开 `index.ts` 提供纯 `resolveExternalResources({input})`、`selectExternalResources({resources,area})` 和 `buildStripeObjectLink({scope,kind,id})`。前两者返回资源列表，对象链接返回 `ResourceAction | null`，沿用入口范围语义。[应用组装](../packages/saas-cloudflare/src/composition/external-resources.ts)的 `getExternalResources()` 使用 React request cache，读取服务端配置并显式投影，无网络或数据库查询。页面/组件先完成平台管理员授权再读取；DTO 不含原始环境、密钥或任意传入 URL。

目录与链接规则保持同一模块；消费方不得拼接平台 URL。无注册插件框架、provider class、独立 REST/MCP、重定向代理或通用表达式模板。构建元数据接口独立于 Cloudflare binding 对象，不把能力绑定变成标识来源。

## 链接与缺项规则

链接仅使用固定 HTTPS 平台 origin，路径段/查询参数按其位置编码。Cloudflare 从可用的账户和资源标识定位；Queue 只有名称而无控制台 UUID 时保留产品入口，不声称精确定位。DNS zone 名称与站点完整主机名不能混为一谈。

Queue 的 UUID 可由 Cloudflare List Queues API 的 `queue_id` 获得；Wrangler binding 只声明队列名。setup 复用既有列表/创建响应，将当前绑定引用的队列保存为 `vars.CLOUDFLARE_QUEUE_IDS` JSON（`CloudflareQueueIdentity[]`：accountId/name/id）。不新增查询，不保存未绑定队列或凭据；重新 setup 替换旧名称/账户的定位记录。构建工具从选定 Wrangler 环境只投影账户、队列名唯一匹配的条目，resolver 再验证账户/ID；缺失、错配、歧义或非法记录回退产品页，缺项对应实际键 `CLOUDFLARE_QUEUE_IDS`。后台不临时查 API，也不读取消息预览。有效ID生成 `/workers/queues/<id>`，当前控制台会进入其 `/metrics` 默认页；缺项回 `/workers/queues`。两个路径均已在现有认证会话核实，旧 `/queues` 产品路径已确认失效并修复。

R2 的 bucket name 与 jurisdiction 已从 Wrangler 保留。当前控制台路由定义已核实为 `/r2/<jurisdiction>/buckets/<name>`；default/eu/us/fedramp 按原区域生成详情链接，未指定区域使用 default，未知区域保留产品入口。当前项目默认桶已实际打开；本账户 EU 列表为空，EU 路径实际进入区域桶查找页，而非路由404，不能将此说成已验证一个存在的EU桶或所有区域权限。

Stripe 明确区分账户与 test/live；对象函数使用现有 `ProviderScope`，支持项目实际需要的 product/price/customer/subscription/invoice/payment intent/checkout session 等平台对象。无 accountId 或非法标识时不得构造可误导的对象级 URL。目录可以展示账户级或平台级兜底，并列明缺少的定位参数。

GA 使用 Property ID，不能由 Measurement ID 推导。Search Console 配置保存完整 `sc-domain:example.com` 或 URL 前缀资源，不自动由站点域名猜测。Google OAuth 使用显式 Cloud Project ID，不能由 OAuth client ID 猜测。GitHub 使用明确的 OWNER/REPO，不能把模板源码仓库当成当前项目。

## 页面与集成

资源中心直接使用现有 Ant Design / ProComponents、统一 `AdminPage` 和全局 provider，不新增旧 PageHeader/shadcn 控件。顶部说明当前部署信息来源，下方可搜索和筛选的紧凑资源列表。资源名称、用途、目标身份、入口范围和动作同时可读；技术标识/配置项可展开查看。筛选使用 URL 状态，直接进入与刷新保持语义；不请求外部平台验证。

共享快捷入口组件接收安全资源 DTO；按 `area` 选择相关资源。配置页按资源关联的配置名称或分区引用同一目录，不复制服务说明。外链新页打开并保留后台调查上下文。所有文案经现有 en/es/zh catalogs，管理员页面沿用 URL locale、主题和窄屏行为。

## 验证与当前支持

纯规则测试覆盖精确/兜底、缺项、不可信标识、编码、Stripe 历史 scope、KV 别名合并及自定义项目名称。服务端适配器测试证明显式投影不泄密。浏览器覆盖 admin 拒绝/允许、目录筛选、配置关联、模块快捷入口、locale 与窄屏；不登录外部平台验证权限或资源存在。

已实现声明式服务目录、纯链接规则、构建元数据读取、server 安全投影、三语资源页与 URL 筛选、配置关联和 billing/SEO/database/scheduler/storage/mail 模块入口；PurchaseDetail 按记录 scope 提供 Stripe 外链。资源页采用统一 AdminPage 与 AntD。

| 覆盖边界 | 检查来源 | 最近实际结果 |
| --- | --- | --- |
| 正常定位、缺参回退、非法路径/协议、历史 Stripe 账户和模式、KV 别名与 R2 区域 | `packages/saas-server/src/modules/external-resources/resolve.test.ts` | 68 项通过 |
| 构建环境隔离、Queue 唯一身份/跨账户/损坏记录、禁止从 preview 或绑定名猜 ID | `tools/external-resource-metadata.test.ts` | 26 项通过 |
| setup 新建/复用/分页、旧 Queue 记录替换、权限/超时/部分失败、无额外远程调用；配置示例 | `packages/tooling/src/setup/tests/{cloudflare,env-example}.test.mjs` | 20 项通过 |
| 安全 DTO、三语紧凑/详情呈现、转义、空资源不留空壳 | server 与资源组件 unit | 10 项通过 |
| 配置页授权先行、三语分组/词条、Tabs 和不可用状态 | config page/workspace/diagnostics unit | 32 项通过 |
| 三语筛选与刷新/空态恢复、异常筛选参数、390 dark 键盘披露与配置/Jobs 路径、匿名/member HTML/RSC保护 | `tests/e2e/admin-resources.test.ts` | 统一固定候选本轮 8/8 实际通过 |
| 三语 × 390/1440 × light/dark 布局、单一标题/主区、整页无横向溢出 | 统一候选 `tmp/admin-visual/` 与 `tmp/admin-resources-complementary-visual/` 的记录和截图 | 原6状态与补充6状态，累计12组合实际通过 |

2026-11-01 用户要求复核后，当前源码上述 9 文件共 **156 个不同定向 unit** 已重新执行通过（重复执行不累计）。浏览器补充了异常 provider/category、纯空白搜索、三语 390 dark、Enter/Space 披露往返、整页宽度和独立 Page 的 console/pageerror 检查；统一固定GA候选新构建130.4s后，资源 **8/8 项实际通过**（`/tmp/xsaas-admin-final-validation-20261101/e2e-supplementary-5.log`），包括此前失败的en手机同步场景。三语390 light/1440 dark另6状态已在该产物统一补验通过（`visual-resources-complementary.log`），加上前轮6状态累计覆盖12组合；补验包含真实AntD背景、Enter/Space及console/pageerror检查，本域另实看es390 light和en1440 dark截图。整体 lint/typecheck/unit/Vinext/E2E（含 build）/audit 与实际浏览器结果由[后台统一整合任务](../.controller/admin-console/tasks/integration.md)串行验收；资源功能/UI补验已闭环，不据此宣称全体系通过或所有远端资源可登录，本模块未部署。
