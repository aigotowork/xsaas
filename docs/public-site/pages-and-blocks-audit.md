---
schema: document
description: SaaS 模板公共页面、机器发现端点和可复用区块的现状盘点与补齐建议
tags: [saas, public-site, pages, blocks, discovery]
---

# SaaS 模板公共页面与区块盘点

> [文档地图](../README.md) · [领域入口](README.md)

盘点日期：2026-11-01。本报告保留实施前的源码基线与建议，包含当时尚未提交的改动；未读取生产 CMS 内容。用户随后已授权实施，当前支持与 Swagger 决策以[体系设计](README.md)为准，执行与验收见[Delivery](../../.controller/public-site/delivery.md)。下列“缺失”与“不引入 Swagger”均是实施前判断，不代表当前状态。

模板已经较完整地覆盖账户、团队、计费、管理后台和 API/Agent 接入。主要缺口集中在公开获客、产品信任、更新传播，以及把模板自身的介绍替换为具体产品内容的复用方式。

## 先澄清几个路径

| 提法 | 实际含义 | 本项目判断 |
| --- | --- | --- |
| `/.well-known.txt` | 通常想到的是 `/.well-known/` 目录；各协议在其下规定不同文件名 | 不需要创建这个 `.txt` 文件；已有 API 与 OAuth 发现文档 |
| `/swagger` | 常见的 API 文档 UI 路径，路径本身没有统一要求；OpenAPI 是接口描述规范 | 已有 `/docs/api` 和 `/api/v1/openapi.json`，不需要为相同内容再引入 Swagger UI |
| `/skills` | 可以作为产品技能的展示、下载和安装指南页 | 尚无此页面；是否提供取决于是否有值得发布的产品工作流 |
| `SKILL.md` | Agent Skills 技能包中的规范文件，通常是 `<skill-name>/SKILL.md` | 格式规范不要求网站必须有 `/skills`、`/skill.md` 或某个统一的 HTTP 发现路径 |
| `/llms.txt` | 帮助 Agent 了解站点的文本入口，属于社区提案 | 已实现；它不等于技能包，也不能保证搜索或模型一定读取 |
| `/about` | 面向人的公司或产品介绍页，是常见约定 | 当前缺失独立页面 |

## 已有能力

| 能力 | 现有路径或区块 | 源码依据与边界 |
| --- | --- | --- |
| 首页与营销基础区块 | `/`；Hero、技术栈、Features、CTA、FAQ | [首页](../../apps/starter/host/src/app/[locale]/(marketing)/page.tsx)、[区块目录](../../apps/starter/host/src/app/[locale]/(marketing)/_components/landing)；内容围绕 SaaS 模板及 GitHub，尚非通用产品内容契约 |
| 博客 | `/blog`、文章、标签、作者与分页 | [博客路由](../../apps/starter/host/src/app/[locale]/(marketing)/blog)；启用状态受内容配置控制 |
| 文档与搜索 | `/docs`、文档详情、`/api/docs/search` | [文档路由](../../apps/starter/host/src/app/[locale]/(marketing)/docs)、[内容配置](../../apps/starter/config/content-sources.ts)；不必另外建设一套重复帮助中心 |
| API 文档 | `/docs/api`、`/docs/authentication`、`/docs/api/errors` | [API 指南](../api/internals.md)；已有规范、鉴权和错误说明 |
| REST 与 OpenAPI | `/api/v1`、`/api/v1/openapi.json` | [公共路径常量](../../apps/starter/config/constants.ts) |
| MCP 与客户端接入说明 | `/mcp`、`/docs/mcp` | [连接区块](../../packages/saas-client/src/features/shared/agent-connection)、[公共路径常量](../../apps/starter/config/constants.ts) |
| API 与 OAuth 发现 | `/.well-known/api-catalog`、`/.well-known/oauth-authorization-server`、`/.well-known/oauth-protected-resource` 及资源专属形式 | [Worker 路由](../../apps/starter/host/worker-entrypoint.ts)、[API 发现说明](../api/internals.md#discovery-well-knownapi-catalog) |
| Agent 文本阅读 | `/llms.txt`、公共页面 `.md` 形式、`Accept: text/markdown` 协商；`/docs/llms.txt` 重定向 | [文本索引](../../packages/saas-server/src/modules/content/llms.ts)、[Markdown 服务](../../packages/saas-server/src/modules/content/representations)、[重定向](../../apps/starter/host/src/app/docs/llms.txt/route.ts) |
| 搜索与分享基础 | `/robots.txt`、`/sitemap.xml`、OG 图、favicon、SVG 图标 | [robots](../../apps/starter/host/src/app/robots.ts)、[sitemap](../../apps/starter/host/src/app/sitemap.ts)、[图标](../../apps/starter/host/src/app/icon.svg)、[站点 metadata](../../packages/saas-vinext/src/utils/root-metadata.ts)；受 SEO 配置影响 |
| 基础法律页面 | `/terms`、`/privacy` | [法律页面](../../apps/starter/host/src/app/[locale]/(legal))；具体产品仍需校订其业务内容 |
| 用户反馈闭环 | `/feedback`，对应管理后台处理与联系 | [反馈页面](../../apps/starter/host/src/app/[locale]/(marketing)/feedback/page.tsx)、[通信说明](../communications/README.md)；可复用提交与跟进能力，不等于已有销售联系页 |
| 登录后基础页面与区块 | 登录注册、找回密码、设置、会话、团队、账单、通知、API keys | [应用路由](../../apps/starter/host/src/app/[locale]/(app))、[共享组件](../../packages/saas-client/src/components)；不属于本轮主要缺口 |
| 套餐卡片 | 登录后的 billing 内有 `PlanCards` | [卡片实现](../../packages/saas-client/src/features/dashboard/teams/[teamSlug]/billing/_components/plan-cards.tsx)；未提供匿名可访问的 `/pricing` |
| 异常与空状态基础 | `PageErrorState`、`EmptyStateCard`、部分路由的 `error.tsx` / `not-found.tsx` | [错误区块](../../packages/saas-client/src/features/feedback/page-error-state.tsx)、[空状态区块](../../packages/saas-client/src/components/empty-state-card.tsx)；未发现统一站点级自定义 404/错误边界 |
| Worker 存活探针 | `/_worker/health` | [Worker](../../apps/starter/host/worker-entrypoint.ts)；只返回 `{ok:true}`，不能据此认定 D1、KV、邮件或计费可用 |

## 页面缺口与建议顺序

P0 表示适合先补成模板基础能力；P1 表示常见可选模块；P2 表示由具体产品场景决定。名称是建议 URL，并非必须遵守的标准。

| 顺序 | 页面 | 当前状态 | 最小有用内容与复用方向 |
| --- | --- | --- | --- |
| P0 | `/pricing` | 缺失；登录后有套餐卡片 | 公开套餐、计费周期、权益对比、计费 FAQ、注册/升级/联系入口；价格和权益读取计费目录，不能另写一份营销规则 |
| P0 | `/about` | 缺失 | 产品定位、团队或经营主体、使命、联系方式；不预置虚构团队和经营信息 |
| P0 | `/contact` | 缺失；有 `/feedback` | 支持与销售联系入口、服务时间或回复预期；按需要复用反馈处理能力，保留联系与问题反馈的不同语义 |
| P0 | `/security` | 缺失 | 已实现的安全措施、漏洞报告方式、相关政策链接；只陈述可证明的能力 |
| P0 | 统一 404 与错误界面 | 部分具备 | 本地化错误说明、返回首页或工作台、重试和联系入口；由框架状态码和边界触发，不靠普通 `/404` 或 `/500` 页面模拟 |
| P1 | `/changelog` | 缺失；有博客基础 | 按产品版本或日期发布更新，支持独立列表与详情；可复用内容能力，保留更新的分类与发布时间语义 |
| P1 | `/status` 或 `status.<domain>` | 缺失；存活探针不替代此页 | 真实运行状态、事件记录和订阅入口；优先接已有状态服务，故障时入口应尽量独立于主应用 |
| P1 | `/help` 或 `/support` | 缺独立入口；有文档与反馈 | 汇总文档搜索、常见问题、联系支持和状态；内容少时可直接用现有 `/docs` 与 `/feedback` |
| P1 | `/features`、`/use-cases/*` | 只有首页功能区块 | 具体产品能力、使用步骤、界面演示与场景案例；有足够独立内容才建页面 |
| P1 | `/integrations`、`/integrations/[slug]` | 有 MCP 接入指南，缺产品集成目录 | 说明可连接服务、前置条件和操作步骤；Agent 客户端连接继续复用现有 MCP 指南 |
| P1 | `/customers` 或 `/case-studies/*` | 缺失 | 真实案例、使用前后结果、已获授权的引用；没有案例时关闭 |
| P1 | `/skills` | 缺失 | 面向 Agent 的产品技能说明、版本、安装方法与公开技能包；先有完整可复用工作流，再提供目录页 |
| P2 | `/roadmap` | 缺失 | 公共方向与建议入口；只适合确实维护公开路线图的产品 |
| P2 | `/waitlist`、`/demo`、`/contact-sales` | 缺失 | 分别服务未上线、可体验演示、销售主导的产品；不必全部同时存在 |
| P2 | `/compare/*`、`/alternatives/*`、`/solutions/*` | 缺失 | 有明确细分市场与真实差异时再建设，避免无内容的 SEO 占位页 |
| P2 | `/careers`、`/press`、`/brand` | 缺失 | 招聘、媒体、品牌资源，有真实运营需求时启用 |

合规扩展按产品与市场选择：Cookie 说明和偏好管理、DPA、分处理者列表、可接受使用政策、退款政策、无障碍说明。它们没有统一的必选路径。已有事务邮件不等于已有营销订阅；Newsletter 需要完整的订阅、确认、偏好和退订流程。

## 机器端点缺口

| 顺序 | 路径 | 当前状态 | 建议 |
| --- | --- | --- | --- |
| P0 | `/.well-known/security.txt` | 缺失 | 按 RFC 9116 发布真实安全联系人和有效期；可指向 `/security` 的报告政策。`Contact` 与 `Expires` 必需，不能随请求把到期日无限向后滚动 |
| P0 | `/.well-known/change-password` | 缺失；已有改密能力 | 以临时重定向连接实际改密入口，复用登录与本地化流程，便于密码管理器发现 |
| P1 | `/feed.xml` 或 `/rss.xml` | 缺失 | 博客或更新日志需要外部订阅时提供；选择一种稳定 URL 即可，复用同一公开内容来源 |
| P2 | `/manifest.webmanifest`、Apple touch icon | 未发现；favicon 与 SVG icon 已有 | 产品需要安装到桌面/手机主屏幕时提供；manifest 本身不代表具备离线或完整 PWA 能力 |
| P2 | `/llms-full.txt` | 缺失；已有索引和逐页 Markdown | 只有消费者确实需要整站单文件文本时增加；大体量内容通常优先保留索引与分篇读取 |
| P2 | `/.well-known/agent-card.json` | 缺失 | 仅实现 A2A 协议时发布；已有 MCP 不自动等于实现 A2A |
| P2 | `/humans.txt` | 缺失 | 可选的团队署名文本，优先级较低 |

无需仅为凑齐路径新增 `/.well-known.txt`、`/swagger`、`/openapi.json` 别名、旧 ChatGPT Plugin 的 `/.well-known/ai-plugin.json`、没有广告业务的 `/ads.txt`，或与现有存活探针重复的 `/health`。OIDC、WebAuthn 跨域等其他 well-known 文档只在实际实现相应协议时添加。

`/skills` 如需发布，建议先选一个真实产品工作流，交付包含 `SKILL.md` 的版本化技能目录，并从 `/docs/mcp` 与 `/llms.txt` 提供入口。网站展示路径由产品决定，不宣称是通用发现标准。仓库内供开发使用的 `.codex/skills` 不应直接被当成产品公开技能目录。

## 区块缺口

| 区块 | 当前支持 | 补齐重点 |
| --- | --- | --- |
| Header、Footer、主题、语言切换 | 已有 | 随实际启用能力呈现导航；当前 Footer 与营销内容仍带有模板维护者社交和推广信息，派生产品需明确品牌归属 |
| Hero、Features、FAQ、CTA | 已有 | 从具体产品内容组合；技术栈与部署终端属于当前模板用途，不应强制出现在所有产品首页 |
| Pricing 与权益对比 | 部分具备 | 分离可公开展示的价格/权益与登录后的结算交互，复用同一计费目录 |
| Product demo、截图或视频 | 缺通用产品演示区块；有模板部署终端 | 展示核心操作和产出，提供清晰说明与可访问替代内容 |
| How it works、步骤说明 | 缺独立通用区块 | 表达从开始使用到完成目标的流程，避免只展示功能名 |
| Testimonials、客户 Logo、案例、成果数字 | 缺失 | 采用真实、授权、可解释的数据；没有内容时可不渲染 |
| Integration cards 与连接指南 | 部分具备 | 保留现有 MCP 客户端接入能力，补具体产品的集成卡片与详情 |
| Contact / sales form | 部分具备；有反馈表单与后台闭环 | 依据联系目的选择所需字段与处理队列，不复制一套投递机制 |
| Changelog timeline 与更新提示 | 缺失 | 公共更新列表和应用内更新入口共享发布记录，区分产品更新与用户通知 |
| Newsletter / waitlist | 缺失 | 连同订阅状态与退订一起交付，不能只有一个邮箱输入框 |
| Empty、Error、Loading、Page header、Table、确认操作 | 已有基础 | 在真实页面补齐缺的状态和动作，无需另建重复组件库 |
| Onboarding checklist、Demo data | 未发现独立通用模块 | 在产品确实需要引导时提供完成第一项任务的流程；默认不强加向导 |
| Usage / quota / upgrade 提示 | 有计费与权益基础 | 需要消费额度的产品可增加面向用户的展示区块，数值与限制复用现有权益和用量服务 |

建议把模板交付理解为「可组合区块 + 完整页面样例 + 真实数据和处理能力」。先在真实页面建立复用，再提取稳定契约；当前没有必要建设通用页面搭建器。

## 建议的第一批范围

1. 完成公开 `/pricing`、`/about`、`/contact`、`/security`，以及 Header / Footer 中对应入口和品牌内容替换方式。
2. 增加 `security.txt` 与改密发现端点，并补齐站点统一异常体验。
3. 从匿名访客读价格、理解产品、联系支持、注册到实际购买，验证完整路径与关闭付费功能时的回退。
4. 将 changelog、订阅 feed、外部状态页入口作为下一组可选能力；产品以 Agent 为主要用户时，将版本化产品技能包和 `/skills` 提前。

新增公共页面仍遵循现有机制：人看的页面在 `app/[locale]`，静态公共路由加入 [STATIC_PUBLIC_ROUTES](../../apps/starter/config/constants/public-site/public-routes.ts)，公开索引和 Markdown 输出沿现有内容/SEO 机制扩展。机器端点不走语言前缀；Worker 处理的协议路径沿现有路由边界。页面关闭时，导航、站点地图和发现索引应同步反映实际可用性。内部 admin API 与 MCP 继续使用自己的授权和发现边界。

## 核对来源与验证边界

- [IANA Well-Known URI 注册表](https://www.iana.org/assignments/well-known-uris/well-known-uris.xhtml)：核对 `api-catalog`、OAuth、`security.txt`、`change-password` 与 `agent-card.json` 的注册情况。
- [RFC 9116](https://www.rfc-editor.org/rfc/rfc9116.html)：`security.txt` 的路径与字段要求。
- [W3C change-password URL 草案](https://w3c.github.io/webappsec-change-password-url/)：密码修改发现与临时重定向。
- [Agent Skills 格式规范](https://agentskills.io/specification)与[客户端接入指南](https://agentskills.io/client-implementation/adding-skills-support)：技能目录、`SKILL.md` 与不同运行环境的发现方式。
- [llms.txt 提案](https://llmstxt.org/)：站点 Agent 文本入口的定位。

本轮是源码盘点与建议整理，没有实现上述候选页面，也没有声明已完成线上可用性或业务链路验证。

验证结果：本报告的本地链接均可解析。按仓库要求运行 `pnpx fallow audit`，退出码为 1；其范围为当前分支相对基线的 1720 个变更文件，报告了未使用代码、循环依赖、重复与复杂度等代码问题。本轮仅新增本报告，没有修改或修复这些代码。
