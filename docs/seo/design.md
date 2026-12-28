---
schema: document
description: SEO 与内容发布体系的模型入口、现状、设计决定及代表场景
---

# SEO 与内容发布体系

> [目录入口](./README.md) · [文档地图](../README.md)

这套模板采用“内容来源 → 页面事实 → SEO 规则 → 公开产物与运营检查”的结构。代码页面、CMS、MDX 各自维护内容和元信息；SEO 统一生成 metadata、canonical/hreflang、sitemap 及结构化数据所需的信息。SEO 工作台独立于 CMS，业务可选择纯文件、CMS 或明确分区的混合来源。

设计已完成，用户已授权在排除过度设计后实施。当前[首版实施](../../.controller/seo/implementation-delivery.md)由五位领域主控推进，尚未完成的功能保持目标状态。[提案](../../.controller/seo/proposal.md)记录已确认方向，[设计交付](../../.controller/seo/design-delivery.md)记录方案验收。2026-11-01 的现状依据为源码、配置与测试定义；设计阶段没有运行浏览器旅程、生产抓取或官方收录查询；实施证据见[当前整合任务](../../.controller/seo/implementation/integration.md)。

| 阅读入口 | 负责的问题 | 后续模块主控 |
| --- | --- | --- |
| [SEO 核心](./core.md) | 页面身份、目录完整性、索引/sitemap 决策、metadata、URL/语言、JSON-LD/OG | seocore-sake |
| [内容来源与 Blog/Docs](./content.md) | 来源配置/读取、MDX 编译产物、阅读导航、搜索与机器文本 | seocontent-lulu |
| [CMS 能力与发布一致性](./cms.md) | 部署能力、提交与后处理结果、缓存失效、定时计划与恢复 | seocms-mura |
| [SEO 管理工作台](./admin.md) | 页面目录/路径树、详情、真实 XML、来源定位、主动检查 | seoadmin-bonu |
| [SEO 检查与工具](./checks.md) | 规则/HTTP 检查、CLI/CI、覆盖与失败、官方工具与候选依赖 | seocheck-kiki |
| [跨模块整合与实施](./integration.md) | 唯一契约、关键决定、调用路径、共享文件、迁移及最终验收 | sitemap-noka |

本文件维护共同模型与 S1–S9；字段、函数签名和模块开发单元只由所属领域设计维护。进入实现后改为链接原生声明，避免两份合同漂移。

## 1. 当前源码与验证边界

五域原生能力已接线，跨模式构建、真实绑定与浏览器接受仍由整合 Task 统一记录；源码存在和 focused 测试通过不代表当前部署已更新。

| 方面 | 当前实现入口 | 接受边界 |
| --- | --- | --- |
| Metadata / URL | [统一输出](../../packages/saas-server/src/modules/seo/output/metadata.ts)、[普通代码页面](../../packages/saas-server/src/modules/seo/output/declared-page.ts) | 完整嵌套输出、真实语言、按页政策；代码/CMS/MDX 实际 HTML 待统一接受 |
| 目录与 sitemap | [事实/目录](../../packages/saas-server/src/modules/seo/pages/contracts.ts)、[政策](../../packages/saas-server/src/modules/seo/policy/resolve.ts)、[输出](../../apps/starter/host/src/app/build-sitemap.ts) | 完整性/冲突失败、真实翻译、可信日期或省略；不自动发现未声明路由 |
| 内容来源 | [拓扑配置](../../apps/starter/config/content-sources.ts)、[单页服务](../../packages/saas-server/src/modules/content/service.ts)、[目录组合](../../packages/saas-server/src/modules/content/directory.ts) | 一 CMS reader 与不重叠 MDX 分区；失败、禁用与空集合分开 |
| Blog / Docs | [Blog 服务](../../packages/saas-server/src/modules/content/blog/service.ts)、[Docs 服务](../../packages/saas-server/src/modules/content/docs/service.ts) | 保留现有阅读界面；代码参考独立；跨来源旅程待候选接受 |
| MDX | [构建插件](../../packages/tooling/src/build/content/plugin.ts)、[内容 schema](../../packages/saas-server/src/modules/content/schemas/frontmatter.ts)、[产品样例](../../apps/starter/content/README.md) | 已有独立 Vinext/Worker/dev 探针；样例默认 draft，组合构建另验 |
| CMS 可选化 | [能力常量](../../apps/starter/config/cms.ts)、[构建快照](../../packages/tooling/src/build/site-build-config.ts) | 菜单/调用/契约同一部署位；独立 OpenAPI on/off 已实际生成；纯 MDX/off 待候选接受 |
| CMS 发布 | [效果报告](../../packages/saas-server/src/modules/cms/cache/cms-cache-purge-report.ts)、[定时计划](../../packages/saas-server/src/modules/cms/publishing/cms-scheduled-publishing.ts) | 已提交与各效果分开；没有持久恢复保证，真实 D1/KV 回归待完成 |
| SEO 运营 | [AntD 后台](<../../packages/saas-admin/src/features/seo/screen.tsx>)、[检查服务](../../packages/saas-server/src/modules/seo/checks/service.ts)、[CLI](../../packages/tooling/src/commands/seo-check.ts) | 当前页有界报告、实际 HTTP/XML；后台浏览器与组合接受待完成 |

管理后台新增界面采用现有 Ant Design / Pro；公开页面与用户 dashboard 维持现有设计系统。各领域源码/定向验证证据在其实施 Task，最终支持以整合证据为准。

## 2. 目标架构与职责

```mermaid
flowchart TB
    Code[代码页面声明] --> Facts[来源组合与页面事实]
    Files[MDX 清单与正文模块] --> Facts
    Cms[CMS 适配器] --> Facts
    Config[内容拓扑与有效能力] --> Facts
    Facts --> Policy[统一 SEO 纯规则]
    Facts --> Reading[Blog / Docs / 导航 / 搜索]
    Policy --> Metadata[Metadata 与社交信息]
    Policy --> Sitemap[Sitemap]
    Policy --> Graph[可见内容 JSON-LD]
    Facts --> Admin[独立 SEO 工作台]
    Policy --> Admin
    Facts --> Checks[规则预期与真实 HTTP 检查]
    Checks --> Admin
```

箭头表示数据供给。内容域拥有正文、来源及路由组合；核心拥有共同事实、政策与输出；CMS 拥有启停和写入结果；检查拥有具体时间的实际证据；后台负责组合与导航。Docs 阅读树、URL 路径树、sitemap 是三个不同视图。

业务模块在进程内直接调用函数。不建立第二个 SEO 内容数据库、微服务或通用爬虫平台。全站配置只维护品牌、规范域名、默认描述/图片、标题模板与环境政策；代码/MDX 的页级覆盖跟随声明/frontmatter；CMS 首版只读取已有标题、SEO 描述和封面并支持集合政策，逐条 noindex/sitemap/canonical 编辑留待后续，不借任意 fields 约定伪装已支持。

## 3. 页面事实与来源协议

核心区分稳定内容候选、可变页面路径和翻译组：无公开路径的已发布内容仍可在后台定位；slug 改变不应丢失源记录身份。来源分页只列轻量事实，不加载全站正文；单页的正文、metadata、JSON-LD 和分享图复用同一次解析。合同和预算见[核心 §3–5](./core.md#3-身份目录与管理合同)及[来源读取](./content.md#所有权与原生边界)。

公开读取只暴露已发布、公开的内容；后台每次先平台管理员鉴权，再看草稿、归档、未映射候选与源文件定位。管理快照不写公共缓存，也不整体下发客户端。私有应用只登记抽象路由类别，不枚举用户/team 资源。

完整目录、筛选、计数和路径树出自同一读取依据。部分来源失败时显示已观察下界与未知总量；跨浏览器请求不承诺事务快照。CMS 轻量列表未读取正文时，不声称已验证文章正文价值；空集合/分组政策与正文质量检查分开。

## 4. Sitemap 与索引政策

`indexable` 表示本站将该 URL 作为独立搜索页面的意图，`includeInSitemap` 表示主动发现策略，二者分开。公开可读、robots 指令、XML 包含、HTTP 正确、官方收录也分别表达。canonical 指向其他地址时不列源 URL，但不机械叠加 noindex 阻断合并信号。

统一规则按环境、来源/语言、发布/访问、路由、canonical、集合/页面政策与页面类型求决定，并保留全部稳定原因。allow/include 不能越过硬约束；允许索引但排除 sitemap 是正常组合。noindex 页面仍需缓存清理，不能用最终 XML 行集合代替所有公开路径。

构建位 `FEATURE_SEO_INDEXING_ENABLED` 默认 false。只有生产构建显式启用后才允许索引；preview 页面 header/root metadata 为 noindex、robots 禁爬且不宣告 sitemap，政策性 sitemap 为空。canonical 仅来自配置站点域名，不从请求 Host 推断。

Sitemap 每个真实语言规范 URL 一行，只列真正存在的翻译；fallback noindex 并指向真实 canonical。仅非默认语言存在的内容仍可列出，缺默认成员不伪造 x-default。lastmod 使用可信内容日期，未知则省略；不使用生成时间或 checkout mtime。

首版保留 `/sitemap.xml` 与 Next metadata 输出。来源失败、不完整或冲突时，新生成请求返回 503/no-store/Retry-After，不返回残缺的成功 XML，也不新增旧目录回退存储。首版 sitemap 可用 300 秒无 stale 的外层缓存，部署配置切换按版本隔离；CMS 内容编辑继续依赖既有失效链，不能把单层 TTL 当总传播上限。完整政策见[核心 §6–8](./core.md#6-url语言与请求变体)和[CMS 缓存约束](./cms.md#缓存收敛与可观察性)。

## 5. CMS 配置与关闭语义

首版使用构建/部署配置 `FEATURE_CMS_ENABLED`，集合来源拓扑一并随构建生效。存量默认保留能力；纯文件 fork 显式关闭并选择文件来源。中央 runtime 三键无需增加 cms，也不引入启停代际或每公开请求的开关 D1 查询；后台即时启停留作独立后续需求。

关闭 CMS 的部署不读取 CMS 内容/导航/FTS，数据保留。关闭能力却仍选择 CMS 来源是明确配置错误；合法纯文件/代码来源继续工作。CMS 可以开启但只管理保留数据，某个公开集合仍可选择 MDX。纯文件读取不需要 CMS/D1。

同一构建配置覆盖菜单、直达后台、旧 actions、REST、OpenAPI/MCP 发现及调用、上传/图片、公开读取、搜索、机器端点和任务。静态管理契约在构建时裁剪；部署预检验证 Worker 和文档一致。缓存沿用构建版本隔离与既有失效，不宣称部署后远端浏览器副本即时消失。

普通 build 不取消合法未来计划。禁用期间任务不发布；重启后的逾期计划由 CMS 主控在现有调度机制中采用明确、可验证的最小政策，不为计划恢复建设运行配置平台。详细矩阵和已实现语义由[CMS 设计](./cms.md)维护。

## 6. MDX、Blog 与 Docs

产品文件默认放 `content/blog/<locale>`、`content/docs/<locale>`；根 `docs/` 保留工程文档用途。`apps/starter/config/content-sources.ts` 拥有来源根、集合政策和路径分区，CMS 编辑 schema 继续由 `apps/starter/config/cms-collections.ts` 拥有。普通方式每集合一个来源；同集合并存必须显式不相交分区，不能按配置顺序抢占 URL。

使用官方 `@mdx-js/mdx` 编译器和项目内的薄 Vite 插件，构建期校验 frontmatter/身份/路径/语言，产出轻量清单、惰性正文模块、目录和文本数据。请求期不扫描文件或加载编译器，根布局继续 force-dynamic。MDX 是内容格式，不等于传统 SSG/ISR。已有独立 Vinext/RSC/Worker 探针，整站组合证据见实施整合任务。

保留现有 Blog/Docs 界面，替换读边界。Blog 完整覆盖文章、作者/tag、分页、空态、真实日期与旧路径；Docs 覆盖代码/文件/CMS 组合树、面包屑/前后篇/目录、移动导航、搜索和重定向。代码参考页不依赖 CMS 树。

Markdown、站内搜索和 llms 各有独立政策。已登记组件提供文本适配；动态 JSX 无法完整抽取时，必须标明不支持 Markdown，不广告不存在的 alternate。格式、预算、工具取舍及阅读旅程见[内容设计](./content.md)。

## 7. SEO 工作台

独立 `/admin/seo` 首版提供概览、页面列表/路径树、候选详情、实际 sitemap 与问题视图。按用户最新选择，新增后台采用现有Ant Design/Pro组件与AdminConsoleProvider，复杂表格/树/表单直接复用；仅限管理后台，公开页面设计系统保持独立。筛选、聚合后才分页，未映射候选也有稳定入口；不能用当前十行数据拼全站树或全量统计。目录问题按核心原因筛选，HTTP 问题只针对实际检查报告。

内容修改回 CMS、仓库文件或配置工作台。SEO 本身不保存另一套覆盖值，也不承担重新发布或全站清理。详情分开显示“规则应包含”“本次 XML 观察”“本次 HTTP 验证”；没有历史回执时写未记录，不从当前行反推过去清理成功。

首版检查结果只留当前页面，可下载由调用者保存；刷新/离页不能查原结果。XML 来自真实 HTTP 获取，失败显示未取得，不把即时构建结果当线上产物。页面流程、权限、线框、查询/动作及局限见[后台设计](./admin.md)。

## 8. 发布一致性与恢复

CMS 先提交内容，必须同时成立的 D1 关系使用同一个 batch；随后分别结算搜索、排程、tag、HTML/Markdown、外层缓存、warm 与延迟再清理。搜索失败不阻止其他应执行步骤；已提交后不误报“保存失败”，也不靠重新 publish 恢复缓存。

首版复用现有报告、Queue 重试与延迟再清理。搜索失败不再阻断清理；已发布内容重试可按当前事实补搜索/缓存。没有 outbox、持久 receipt 或恢复扫描；丢响应、入队失败、重试耗尽不保证自动恢复，已发布重试也不补丢失的历史版本。

定时消息必须匹配当前状态、日期和行修订。禁用时收到的消息在读 CMS 前跳过并 ack；之后须重新保存计划或手动发布。启用后才交付且仍匹配的逾期计划可补发；普通构建不废弃未来计划。部署开关没有停用历史，不能识别“禁用期间错过”或承诺自动待审。

撤回、删除、slug/导航、翻译、来源/语言停用的清理使用 before/after/knownPaths 并集，包含 noindex、分页和旧 URL。HTTP 一致性需检查域独立观察。现有缓存层和 120 秒再清理是传播设计，清理失败可能保留旧值；具体估计、前提与恢复见[CMS 设计](./cms.md#发布操作与后处理契约)，没有全球瞬时同步承诺。

## 9. 检查与工具选择

| 范围 | 首版方案 | 能证明的边界 |
| --- | --- | --- |
| 规则/构建 | 来源校验 + 核心预期 + 共享检查，接现有 Vitest/内容构建 | 发现遗漏、冲突、语言/日期/政策矛盾，不证明线上响应 |
| 最终响应 | 有界 HTTP、严格 XML/HTML/robots 解析，必要时现有 Playwright 比较原始 HTML/流式 metadata/爬虫 UA | 仅所选目标、地点与时刻；局部输入不声称全站一致 |
| 运营 | Search Console/Bing、Lighthouse/PSI/CrUX、Screaming Frog 等外部入口 | 官方收录、实验室性能、真实用户指标各自独立，首版不内置 OAuth 汇总 |

后台同步检查最多 8 页、32 请求、8 秒 HTTP 执行预算，输入准备另受核心读取预算，直接返回报告；不建检查历史、可查询 runId 或周期任务。CLI/CI 使用同一规则与报告，命令、退出码、取消/部分失败、范围和保留均见[检查设计](./checks.md)。纯规则和最终 HTTP 分开运行，普通后台浏览不触发全站抓取。

继续用 Next Metadata/metadata routes、现有 JSON-LD/OG/schema-dts 与 unified/Valibot。MDX 首选官方薄接线，Content Collections/Velite/Fumadocs 作为有具体缺口时的备选；严格 XML/robots 检查的小型解析器需实施探针，不自造通用解析器。实施已选用官方 `@mdx-js/mdx` 构建编译，以及 `saxes` / `robots-parser` 的响应解析；没有安装备用内容框架。精确版本、实际调用和验证边界见各领域设计/Task。未声明公开路由的自动扫描仍需后续补齐，现有规则不能据此发现所有漏登记页面。

## 10. 实施顺序与验收场景

各设计负责人现已承担本域主控，按[实施交付](../../.controller/seo/implementation-delivery.md)分派必要子 Agent 并推进代码；总控管理公共契约、共享文件与最终组合。契约就绪即可并行编码，最终接受必须调用真实提供方。精确开发单元见五份领域设计，跨域依赖与迁移见[整合方案](./integration.md)。

| 切片 | 可交付结果 | 进入与最终接受条件 |
| --- | --- | --- |
| A 规则与可见性 | 现有代码/CMS 接统一目录与原因；后台目录/详情/真实 XML；修正日期与冲突 | 核心/来源合同可开工；真实 XML、管理隔离与纯投影接通才接受 |
| B 文件内容与 CMS 可选 | MDX Blog/Docs、代码参考独立、来源配置及完整 CMS 启停 | 编译探针与部署能力门禁；纯文件/混合/关闭所有暴露面联测 |
| C 发布与检查闭环 | 提交/效果/恢复、定时启停、CLI/CI/后台有界检查 | 真实本地 D1/KV/Queue 与最终 HTML/XML 旅程；线上传播另留证据 |
| D 按需求扩展 | 周期/历史、官方 API、容量触发的 sitemap 分片 | 独立需求与完整新契约；不为预留功能提前建表或服务 |

下表是全套设计共同使用的场景定义，各模块引用编号，不另改词义：

| 编号 | 场景 | 预期与关键反例 |
| --- | --- | --- |
| S1 | 开发者新增普通页面 | 一次声明关联事实/metadata/政策；未声明路由的自动扫描为后续能力，当前需开发者登记 |
| S2 | 运营看已发布但不在 sitemap | 无路径候选也可定位，区分未映射/noindex/集合排除并回原来源修改 |
| S3 | CMS 发布、定时发布、撤回 | 提交、后处理与实际 XML/HTML/搜索分开；失败可恢复，不能重复写已提交内容 |
| S4 | 纯 MDX 部署 | Blog/Docs/代码指南/SEO 可用；内容读取无 CMS 依赖，旧入口/缓存/任务不能绕过关闭 |
| S5 | CMS blog + MDX docs | 关闭 CMS 不撤下文件/代码页；来源不抢 URL，Docs 空 CMS 树不遮蔽代码指南 |
| S6 | 移址或翻译缺失 | 旧 URL 清理并按声明处理；真实翻译互返，fallback/不存在分页不伪造 alternate |
| S7 | 来源查询失败 | 目录错误/不完整与 unknown 计数可见；新 XML 请求失败，不返回部分成功或伪空集合 |
| S8 | 运营检查站点 | 同依据准备输入，区分规则、实际 XML 和 HTTP；范围截断/丢响应/官方未接入均保留未知 |
| S9 | 预览/生产及能力切换 | 预览 noindex，生产 canonical 来自配置；门禁、发现契约、缓存和报告依据一致 |

后续代码按根 AGENTS 执行对应 lint/typecheck/unit、Vinext、integration、E2E/build 与 audit。真实绑定、线上多地点缓存、官方数据分别留证据。设计期链接/结构检查与全仓 audit 的结果见[设计整合任务](../../.controller/seo/tasks/integration.md)；新的实现与验证记录在[实施整合任务](../../.controller/seo/implementation/integration.md)。

文件来源的选择、文章编写、翻译和 MDX 组件使用见[文件内容指南](file-authoring.md)；仓库内容入口见[content](../../apps/starter/content/README.md)。
