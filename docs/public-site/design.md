---
schema: document
description: 公共站点、产品区块、API 浏览器与机器发现的当前模型及实施规范
tags: [saas, public-site, design]
---
# 公共站点体系设计

> [目录入口](./README.md) · [文档地图](../README.md)

依据[盘点](pages-and-blocks-audit.md)，用户已授权整体设计、headless 子 Agent 实现与总控统一验证。[交付追踪](../../.controller/public-site/delivery.md)承载执行状态；本文件承载场景、边界与当前支持，不以任务完成代替集成验收。

## 目标与范围

面向访客的完整路径：了解产品 → 看定价与能力 → 判断安全与接入方式 → 联系或注册 → 进入已有账单购买。面向开发者：阅读现有 RSC API 参考 → 打开 Swagger 浏览同一 OpenAPI → 查看鉴权与错误指南 → 显式调用。面向 Agent：发现 API/MCP → 获取产品技能 → 按真实权限执行。

本次实现公共 about/contact/security/pricing/changelog/status/skills/integrations 页面、可组合公共区块、博客订阅 feed、安全与改密 well-known、统一错误体验、Swagger 浏览器和统一导航/发现接线。保留现有 API 参考与 JSON 规范；不创建第二份接口声明。

按真实需求启用而非虚构内容：不伪造客户、评价、认证、团队履历、服务在线率或销售承诺。不实现无业务前提的 newsletter、招聘、媒体、DPA、营销许可、A2A 或离线 PWA。现有反馈、文档、计费、内容和权限能力继续复用；不新增数据库表或部署云资源。

## 当前与目标

| 领域 | 已有来源 | 本次目标 | 当前支持 |
| --- | --- | --- | --- |
| 品牌与内容 | SITE_NAME / SITE_URL、现有营销与 i18n | 有实质内容的公共站点与明确派生方式 | 八页已接线；三语言内容/metadata 通过。桌面与 375px 明暗观察已完成；发现推广浮层遮挡，文档流修正待统一候选复验 |
| 价格与权益 | Billing catalog、catalog-content、runtime checkout switches | 匿名可读展示、真实权益、按配置回退 | 完整销售集合与规范权益投影，月/年切换、对比表和 FAQ；进入既有账单流程 |
| 联系与信任 | feedback 服务、真实 auth/会话/权限措施 | 联系与安全说明、报告入口 | contact/security 与 RFC 9116 已实现；邮箱未配置时到真实反馈入口 |
| 更新与订阅 | 当前模板已具备的能力、公开博客来源 | 真实能力更新记录、RSS 输出 | 明示无日期模板基线；RSS 取最多 50 篇公开博客，关闭/空/失败语义明确 |
| 开发者与 Agent | 生成的 OpenAPI、MCP、agent-clients | Swagger 静态浏览器、集成与版本化产品技能 | 版本固定的本地 Swagger 按需加载；workspace-operations 1.0.0 可按版本下载 |
| 运维与恢复 | /_worker/health、局部 error/not-found | 明确探针含义、外部状态入口、统一恢复界面 | status 不编造监测结果；本地化 404 已通过三语言 HTTP/SSR 恢复链接验收；500 保留框架默认处理，见下方限制 |
| 发现 | STATIC_PUBLIC_ROUTES、sitemap、llms、Markdown | 所有新增公共页面同源可发现 | 公共/文档声明已登记，导航和页脚已连接；搜索复用声明的完整翻译路径 |

## 模块与事实归属

```mermaid
flowchart TD
  Visitor[访客 / 开发者] --> Pages[本地化公共页面]
  Pages --> Blocks[公共布局与产品区块]
  Pages --> Catalog[现有计费目录与展示服务]
  Pages --> Feedback[现有反馈与联系能力]
  Pages --> Content[现有公开内容服务]
  Pages --> Spec[构建时唯一 OpenAPI]
  Swagger[隔离的 Swagger 静态浏览器] --> Spec
  Agent[Agent] --> Discovery[llms / API catalog / 产品技能]
  Registry[STATIC_PUBLIC_ROUTES] --> SEO[SEO / sitemap / Markdown / llms]
  Config[公共站点静态配置] --> Pages
  Config --> Machine[security.txt / 状态入口]
```

精确类型由原生代码定义。公共布局位于 apps/starter/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx，命名导出 PublicPageLayout({eyebrow?,title,description,actions?,children})，只负责布局。基础公共内容与联系配置位于 apps/starter/config/public-site.ts，导出 publicSiteConfig，字段 contactEmail: string|null、securityEmail: string|null、securityTxtExpires: string（明确固定 ISO 有效期）、statusUrl: string|null。默认未配置邮箱不编造地址；安全报告可使用现有 /feedback 的绝对 URL。配置不携带秘密，不增加 runtime 开关框架。

现有 STATIC_PUBLIC_ROUTES 是公共静态页面声明的唯一归属。不要再建立平行路由注册表。价格/权益不硬编码第二份；状态未接外部来源时明确没有实时状态信息，不显示绿色“全部正常”。

## 场景和验收

| 场景 | 行为和结果 | 失败/回退 |
| --- | --- | --- |
| P1 了解并联系 | about 解释模板适用方式，contact 可到已有反馈或真实邮箱 | 未设置邮箱仍可提交反馈 |
| P2 比较价格 | 匿名看到来自目录的价格与权益，周期切换可键盘操作 | billing/checkout 关闭时不提供失效购买动作，保留说明与联系入口 |
| P3 判断安全 | 展示真实实现及漏洞报告步骤 | 无认证、无 SLA 声明不补造；security.txt 过期后不假装有效 |
| P4 跟进更新 | 有实际内容的 changelog；RSS 仅含已公开内容 | 内容禁用时符合现有 capability 的关闭语义 |
| P5 接入 API | 参考页链接 Swagger，双方用同一 OpenAPI URL | 不使用在线 validator、不持久化 token、不预填凭证；危险方法默认无执行按钮 |
| P6 安装技能 | skills 说明版本、内容、适用权限和安装；能下载真实 SKILL.md | 不发布内部 .codex/skills；不宣称统一 HTTP 技能发现标准 |
| P7 排查故障 | status 区分存活探针与实际服务状态，错误页有恢复动作 | 未设置外部 status URL 不推断任何依赖健康 |
| P8 本地化与发现 | en/es/zh 页面、导航、metadata、sitemap/Markdown/llms 一致 | 默认语言和关闭开关沿现有规则；机器端点无语言前缀 |

## UI 与内容规范

沿用现有暖灰、amber edge、hairline grid、Shadcn/Base UI 与语义 tokens。页面要有明确的引导区、主内容层次、信息卡、实际链接和下一步；桌面与 375px 手机都可用，支持暗色和键盘。避免整页重复基础卡片堆叠，价格用对比和周期选择，更新用时间线，集成用可行动卡片，安全用可证明措施与报告流程。每页必须有真实可用内容，不交付 TODO、空页面或虚构案例。推广内容仅由 marketing 布局在正常文档流中展示，不进入后台、登录或账户流程，不覆盖页面操作；折叠控制须有本地化可访问名称。尊重 prefers-reduced-motion。

优先 RSC；只有周期切换、复制、Swagger 加载和重试等小区域使用 client。所有产品文案加入 en/es/zh catalog。Swagger 第三方原生 UI 保留其上游文案，项目壳和操作说明本地化，API 机器契约不翻译。

## Swagger 决策

用户明确要求可供人查看的 Swagger，并认可静态资源形式；此指令覆盖此前 AGENTS 对 spec-rendering dependency 的默认限制。Swagger 是开发工具，独立放在本地化 /swagger，使用 PublicPageLayout，不进入 MDX/CMS 文档树、docs sidebar 或 docs 搜索。/swagger、/swagger-ui、/api-docs 都是常见命名，无强制路径标准；本项目选择简短明确的 /swagger。保留既有 /docs/api RSC 参考和鉴权等指南，通过入口链接互通；先前未发布的 /docs/api/playground 直接迁移，不添加兼容层。API_SWAGGER_PATH 与 STATIC_PUBLIC_ROUTES 是路由及 metadata/sitemap/Markdown/llms 接线归属。使用固定版本 swagger-ui-dist 的本地静态资源；不从 CDN 拉运行时代码，不把 Swagger JS 放入 Worker 或首页 bundle，不引入 React Swagger 包。页面按需 iframe 隔离，规范 URL 为 /api/v1/openapi.json。优先只开放 GET/HEAD 的试用，不保存授权，不自动发送请求，不把 admin 规范加入公共 UI。将版本、许可证与再生成命令记录在源码所有者说明中。

## 机器端点与维护规则

security.txt 遵循 RFC 9116，Contact 与 Expires 明确；固定到期时间由维护者更新，不按每次请求滚动延期；可提供 Canonical 与 Policy。change-password 使用 302/303/307 临时跳转到现有实际改密入口，复用本地化与登录流程。RSS 使用公开内容读取与安全 XML 转义，不混入草稿或 admin 内容。静态产品技能是版本化公开指导，不包含 secrets 或内部流程。

导航只链接真正可用的页面。公共页面保持 /[locale] 根布局；机器 App Router 路径登记 NON_LOCALIZED_PATH_SEGMENTS。新增 route metadata、OpenAPI 文档链接、sitemap 和 llms 通过现有源扩展；不直接维护第二套手写 sitemap。

## 已知框架边界

本次只新增本地化 not-found，不接入新的根 error 或 global-error。当前 Vinext 的 segment 错误分支会产生 200；自定义 global-error 的 SSR 分支又会将原始异常 message 作为普通 props 序列化。应用隐藏文案无法修正已生成的状态或移除这些字段。保留默认框架 500；统一、本地化 500 UI 等待上游安全序列化修复后独立交付。完整源码依据与撤回记录见 [discovery Task](../../.controller/public-site/tasks/discovery.md)。

派生产品应在发布前配置真实联系邮箱、状态服务和固定 security.txt 到期日；未配置时页面仍提供实际反馈入口并明确没有实时监测。Changelog 中的模板基线不能作为派生产品的发布日期。

## 基座完整性复审（2026-11-01）

本轮静态复审覆盖当前公共路由、公共配置与区块、更新和 RSS、法律页、账户设置，以及相关通讯设计。结论是常见公开入口已有主体实现，不能据此认定整套 SaaS 已完整或完成新候选验收。以下为改进建议，不扩大当前 Delivery 的已承诺范围；当前 `/swagger` 与推广区域修正的运行证据仍以 integration Task 为准。

| 优先顺序 | 当前支持与不足 | 建议的完整结果 |
| --- | --- | --- |
| 先完成 | 最新 `/swagger` 迁移、推广归属与无遮挡体验尚在统一候选验证；500 有已知框架边界 | 完成现有 Delivery 验收，保留 500 deferred，不以旧路由测试代替新路由证据 |
| 优先改进 | 品牌在 `apps/starter/config/constants.ts`，联系与状态在 `apps/starter/config/public-site.ts`，产品说明在 catalogs；首页和页脚仍有模板维护者推广内容 | 提供派生产品替换清单与明确的品牌配置归属，沿现有配置入口整合；先区分模板展示内容和派生产品内容，不为此建设页面搭建器 |
| 优先改进 | `securityTxtExpires` 是固定日期，联系与状态默认空；设置系统未在本轮证明覆盖这些公共配置 | 将真实经营主体、联系/安全入口、政策修订、状态服务及 security.txt 到期维护接入发布准备流程；复用配置诊断，避免分散的手工遗漏 |
| 优先改进 | `/changelog` 展示无日期模板能力基线；`/feed.xml` 实际读取 blog，尚无产品发布记录模型 | 使用既有内容能力承载有版本、日期、正文的发布记录，使更新列表、详情与更新订阅同源；博客订阅保留现有语义 |
| 优先改进 | `/contact` 指向现有 feedback，已有反馈与后台处理能力；缺少聚合文档、状态和联系入口的支持页面 | 内容足够时增加 `/support` 或 `/help`；区分咨询、故障与安全报告，复用已有处理服务，不另造投递系统 |
| 按产品启用 | 通用公共布局、features/steps/resources、价格、更新和恢复区块已有；产品截图/演示与真实社会证明没有完整通用样例 | 先补实际产品演示的可组合样例；客户评价、Logo、成果数字只在取得真实材料后启用 |
| 上线前专项 | `/privacy`、`/terms` 已有通用文本，修订时间仍为固定 2025 年；Analytics 同意管理正在其他团队实现，未纳入本次候选 | 核对实际收集的数据、供应商、保留与删除规则、联系主体和政策版本；等 Analytics 独立验收后核对授权及撤回行为，不把功能开关等同于用户同意 |
| 基座后续能力 | 账户设置与通讯设计未提供账号擦除入口，本轮也未找到用户数据导出流程；通行密钥和会话管理已存在 | 独立设计数据导出/注销、团队所有权转移、订阅和余额处理、异步清理及保留规则；不能仅加“删除账户”按钮 |

不建议仅为完整目录增加 `/features`、`/customers`、`/roadmap`、`/demo`、newsletter 或每一种协议文件。SAML/SCIM、组织强制 MFA、出站 webhook/SDK 等取决于目标客户与产品契约，不属于当前公共页面缺失。备份恢复、可观测性和通用操作审计需要各自领域的独立证据，本轮页面盘点不据此宣称具备或缺失。

本轮设计中需要继续改善的是派生产品维护成本和页面语义：公共内容更新目前需要编辑多语言 catalog；模板基线与真实产品更新尚未共用发布源；支持、安全和联系的入口不同但处理仍主要复用反馈。保留 `/docs` 阅读指南、`/swagger` 交互浏览、唯一 OpenAPI 生成源的职责划分，不再增加同义路由。

## 实施状态入口

实际实现范围、逐轮验证、失败与未验收变体见[集成任务](../../.controller/public-site/tasks/integration.md)。本设计定义长期内容和模块边界，不把候选运行结果当成持久能力承诺。
