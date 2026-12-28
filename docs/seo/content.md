---
schema: design
description: 构建期 MDX、来源中性 Blog/Docs 与机器表示
status: active
owner: seocontent-lulu
---

# 内容来源与阅读

> [文档地图](../README.md) · [领域入口](README.md)

本域唯一方案与实现支持记录。领域主控 **seocontent-lulu**；[当前实施 Task](../../.controller/seo/implementation/content.md)；[实施裁决](../../.controller/seo/implementation-delivery.md)优先于原设计草案。整体页面事实/政策见[核心](./core.md)，CMS 写入/发布见[CMS](./cms.md)，跨域验收见[整合](./integration.md)。

## 当前范围

首版以部署拓扑组合代码、CMS、仓库 MDX，保留既有 Blog/Docs、JSON-LD、OG、i18n、CMS 渲染与全文索引。没有第二个内容数据库、动态插件容器、独立文档框架或搜索服务。

**CMS 只有构建/部署开关 `FEATURE_CMS_ENABLED`**，同步能力来自[CMS_ENABLED](../../apps/starter/config/cms.ts)。不扩运行时配置三键、不引入激活 revision、lastDisabledRevision、每公开请求开关 D1 读取或运行时 OpenAPI superset。来源拓扑/代码模块/能力变化需要重建部署；不承诺即时撤回旧浏览器响应。

| 能力 | 当前源码支持 | 验证与边界 |
| --- | --- | --- |
| 唯一拓扑与分区 | [apps/starter/config/content-sources.ts](../../apps/starter/config/content-sources.ts)、[纯校验](../../packages/saas-server/src/modules/content/configuration.ts) | 默认保持 CMS；部署关闭 CMS 却仍选择 CMS 是配置错误 |
| 中性摘要、正文与来源目录 | [原生合同](../../packages/saas-server/src/modules/content/contracts.ts)、[服务](../../packages/saas-server/src/modules/content/service.ts)、[目录](../../packages/saas-server/src/modules/content/directory.ts) | 真实D1来源回归1项通过，覆盖轻枚举/草稿隔离/标签翻译；整站与跨模式浏览器由统一候选验收 |
| MDX 编译、轻摘要、惰性正文/文本 | [构建器](../../packages/tooling/src/build/content/build.ts)、[Vite 插件](../../packages/tooling/src/build/content/plugin.ts)、[文件产物](../../packages/saas-server/src/modules/content/file-types.ts) | 独立 Vinext/Vite/RSC/Worker production 和 dev edit/add/delete 已实测；主站整合构建待总控 |
| Blog 全部既有路径 | [Blog 服务](../../packages/saas-server/src/modules/content/blog/service.ts)、[派生事实](../../packages/saas-server/src/modules/content/blog/page-facts.ts) | 列表、正文、标签、作者、分页、空态、alias、OG/图谱；真实编译 provider+SSR 已测 |
| Docs 阅读、导航与搜索 | [Docs 服务](../../packages/saas-server/src/modules/content/docs/service.ts)、[搜索](../../packages/saas-server/src/modules/content/docs/search.ts) | 代码/CMS/文件组合、组页/fallback/redirect、目录/前后篇/移动导航；真实编译 provider 已测 |
| Markdown 与发现 | [机器路由](<../../apps/starter/host/src/app/markdown/[collection]/[...path]/route.ts>)、[Worker 重写](../../packages/saas-server/src/modules/content/representations/index.ts)、[能力小表规则](../../packages/saas-server/src/modules/content/mdx/route-capabilities.ts) | 完整文本 200，unsupported 406，来源失败 503/no-store；HTML Link/303 由 noka 消费同表 |
| llms | [中性组合](../../packages/saas-server/src/modules/content/llms.ts)、[端点](../../apps/starter/host/src/app/llms.txt/route.ts) | 同一次 core basis，显式 llms 排除不二次读 store；来源不完整时 503 |
| 代码页声明与政策 | [公共声明](../../apps/starter/config/constants/public-site/public-routes.ts)、[Docs 声明](../../apps/starter/config/constants/public-site/docs-routes.ts)、[代码事实](../../packages/saas-server/src/modules/content/sources/code.ts) | 页级 SEO 声明由 core metadata 窄 helper 采纳；terms 公开可索引但排除 sitemap；未声明路由扫描尚未实现 |

## 所有权与原生边界

`PageFacts`、`CandidateRef`、`SourceReadState`、冲突、SEO 决策只引用[core 原生声明](../../packages/saas-server/src/modules/seo/pages/contracts.ts)和[政策](../../packages/saas-server/src/modules/seo/policy/contracts.ts)。本域的 `ContentSummary` 组合事实与公开作者/tag/发现能力；`ContentRead` 增加同组事实、真实格式正文、headings 与可用 Markdown。CMS 数据不会被伪装为 MDX，MDX 也不会制造 CMS 行。

调用入口以[service.ts](../../packages/saas-server/src/modules/content/service.ts)为准：集合轻摘要、按路径单页读取、同次集合 basis 及其纯 selector。RSC 使用 primitive 参数 React cache；没有 RSC request cache 的机器请求显式传 basis，导航、正文与 fallback 从同一批结果投影。CMS source 的 raw basis 仅在 server-only 边界，公开节点过滤已发布/真实语言后再序列化，不把完整 CMS 行发给客户端。

[目录](../../packages/saas-server/src/modules/content/directory.ts)是 core 唯一内容事实 provider，合并代码/来源事实及已有 Blog selector 派生页；core 继续拥有全站组装、冲突与 sitemap 失败政策。本域不维护第二个全站目录。

## 部署拓扑与路径

`apps/starter/config/content-sources.ts` 唯一拥有 Blog/Docs 集合 enabled、indexing、sitemap、来源与分区。`apps/starter/config/cms-collections.ts` 保留编辑字段/标签/导航配置；旧公开 sitemap 开关移除，不维护两份政策。

每集合支持一个 CMS reader 与多个明确分区的 MDX 来源。一个固定 CMS collection 不允许被多个 source 重复枚举；多个 CMS reader 是配置错误。Blog 来源用最终 slug 的显式 slugPrefix 分区，缺前缀者必须独占。Docs 用完整 segment 的 mount 分区，祖先/子树重叠拒绝，不能靠优先级或最长匹配选赢家。CMS 已有 resolvedPath 不因 mount 自动重写；不在分区内的记录保留为 unmapped。

文件 root 限产品 `content/`，不公开工程 `docs/`；构建器检查真实路径、符号链接/大小写、总量、文件/AST/数组边界。Blog tags/authors/纯数字 slug 和 Docs api/authentication/mcp 代码子树保留。文件构建遇重复 ID、URL、alias、非法引用或冲突直接失败，不静默覆盖。

`docs.enabled=false` 关闭内容来源，代码参考页和 `/docs` 入口继续服务、继续声明为 `code-docs`，不受内容 docs 政策误伤。Blog enabled 且为空返回本地化 200 空态，disabled 404；已知来源故障不伪装空集合。

## 事实、语言与日期

- 文件身份为 source+collection+稳定 id+locale，路径改名不改身份；公开旧 URL 通过显式 alias 投影为重定向事实。代码身份来自同一条显式 route 声明。
- CMS candidate 使用 entry.id；翻译仍按 collection+slug 关联，默认行 ID 为组锚，无默认行取稳定最小行 ID。锚删除可能改变组 ID，首版不新增 schema 来承诺永久组锚。
- 公开目录只含已发布真实语言；admin 同时保留 draft/archived/scheduled 与源定位，非 published 一律 unmapped，不占公开 URL。组装/政策/列表共用 core 的 isPublicRouteOwner。
- CMS 轻枚举不读正文、不借标题/FTS证明正文，`contentPresence=unknown`。文章未知或空不因此自动 noindex；已证空的 listing/tag/author/docs-group 由 core content.empty 规则处理。CMS 纯链接组页为空正文。
- CMS publishedAt 使用真实值；不能把 createdAt 或今天作为发布日期/更新时间。文件明确 publishedAt/modifiedAt，未知省略；JSON-LD、OG、正文、metadata 共用同次 ContentRead。
- CMS 分组目录只枚举默认语言及有非空白 titleTranslations 的真实语言，candidate/route.contentLocale 与该真实语言一致；默认标题取原 title。缺译组不作为 inventory 候选。
- Docs 缺译按原阅读语义 fallback，从同一次 inventory 的默认语言正文或分组事实投影；仅请求 route.key.locale 使用请求语言，candidate/contentLocale 保留真实默认语言，rendition=fallback 且目标指向原默认 URL。同组事实与 inventory 不被改写，不制造 hreflang。Blog 缺译 404。
- 纯链接分组保持 contentPresence=empty；回退到同组唯一真实且公开可读的空组时，由[核心政策](../../packages/saas-server/src/modules/seo/policy/resolve.ts)省略 canonical，仍 noindex/排除发现。异常目标与普通 canonical 指向 empty 的拒绝条件由核心唯一维护。
- CMS Blog 标签以 canonical tag ID/slug 保持关系身份，按同次有界枚举得到的 locale+slug 标签覆盖显示名/说明；缺译保留 canonical 显示。纯[标签投影](../../packages/saas-server/src/modules/cms/tags/localize-entry-tags.ts)不读库，Docs 来源不额外枚举标签表。

## MDX 构建与正文

[frontmatter](../../packages/saas-server/src/modules/content/schemas/frontmatter.ts)、[registry](../../packages/saas-server/src/modules/content/schemas/registry.ts)与[限额](../../packages/saas-server/src/modules/content/schemas/limits.ts)是唯一文件 schema。作者/tag 是仓库公开资料，作者无需登录账户、不发布 email；文件作者 ID 带来源命名空间，CMS 旧 URL 保留。跨来源同 tag slug 而身份不同明确冲突，不按显示名自动合并。

新增直接 build devDependencies 仅 `@mdx-js/mdx@3.1.1`、`remark-frontmatter@5.0.0`、`yaml@2.9.1`、`@types/mdast@4.0.4`。复用已有 unified、remark-gfm/stringify、Valibot、highlight/lowlight、CMS renderer，不装 MDX React provider 或新文档框架。

Vite 插件一次生成一致 release 的模块：公开 manifest 无正文/文本；正文 finite ESM import map 按 token 惰性；文本按真实 locale shard 惰性；admin diagnostics 单独动态导入全部状态轻摘要与 repositoryPath；Worker capability 小表只含分区和已发布语言/路径/文本能力。草稿不会生成公开正文 import 或机器文本。

未知动态 JSX/交互组件的 HTML 能力与机器文本能力分开。只有真实完整投影才标 Markdown complete；unsupported 不假装删标签即完整内容，搜索退为明确允许的摘要能力。静态内置 Callout 有对应文本投影。作者组件 import/图片 host 默认收紧，按配置允许；已有 client boundary 保持 React/Vinext 原生处理。正文相对内容链接、anchor、图片和危险 URL 在构建期校验。

heading ID 与 CMS 渲染共用[唯一纯规则](../../packages/saas-server/src/modules/content/mdx/headings.ts)；[正文组件](../../packages/saas-server/src/modules/content/render-body.tsx)分别渲染可信 CMS HTML 与真实编译 MDX，不互相转换正文格式。CMS HTML 实际复用[CmsHtmlBody](../../packages/saas-server/src/modules/content/rendering/components/cms-html-body.tsx)，保留 tiptap/ProseMirror 根类与现有 SCSS。

## 导航、查询与机器输出

Docs 文件导航复用现有阅读 shell，由公开摘要生成；CMS保留已有树顺序、路径和安全图标，使用同一次source basis。[共享纯路径补全](../../packages/saas-server/src/modules/cms/navigation/cms-paths.ts)让旧tree-query与中性来源按祖先slug恢复缺少resolvedPath的group/page；显式路径优先，无slug节点不自造URL，后代继续继承祖先segments。一次nav枚举补全后的同一basis用于条目路径、分组事实和Docs导航，补全结果纳入原预算，不再单查旧树。代码参考区仍由DOCS_ROUTES唯一声明生成。`/docs`始终是200导航页，CMS/文件内容为空或不可用时仍展示代码参考入口。CMS空树或不可用不阻断实际代码页；局部导航失败保留可观察的unavailable状态。首版不宣称已实现设计草案中完整的文件navigation.json编辑模型，当前文件顺序/分组能力以原生adapter为准。

搜索复用代码/OpenAPI 搜索、现有 CMS FTS 与文件构建文本；查询不触发 FTS rebuild。纯文件拓扑不导入 CMS/鉴权/D1；单篇 MDX 按所属分区选择来源，不为其他 CMS 分区枚举内容。真实组合导航确需 CMS 时则明确读取它，不承诺混合侧栏完全零 I/O。

Markdown 沿用现有 `.md`、Accept 协商、内部 `/markdown/` 与下载语义；机器路由同正文 resolver，不旁路来源门禁、不对 MDX 做 HTML 抓取转换。source/alias redirect原样保留301/302/307/308，不把永久性折叠成boolean后改写状态；HTML页面使用Next永久/临时redirect类别。unsupported 为406/no-store，缺失为404，来源故障/冲突为503/no-store。CMS返回保留collection/navigation等失效依赖，构建内容随release切换。机器locale必须属于实际启用集合。

已存在的Docs纯链接分组HTML可读，但`ContentRead.discovery.markdown=unsupported`且没有Markdown正文；其`.md`返回406、`MARKDOWN_UNAVAILABLE`与no-store。真正未知Docs路径仍返回404、`CONTENT_NOT_FOUND`。分组链接和标题不作为虚构的完整Markdown正文，缺译请求回退也保留相同能力。

llms 从一次 core public basis 选择真实公开事实；只为 complete 文本给 `.md`，其他真实页面给 HTML。显式 discovery.llms=exclude 候选作为小集合随同 basis 传递并计字节，不重新 list。统一先列内容链接，再列可执行的Docs Search API和API catalog/OpenAPI/MCP链接，最后保留工作空间能力说明；搜索描述包含q、locale、limit默认/范围合同。不依赖旧CMS专属分节标题或目录顺序。环境noindex不让llms冒充空站，页级排除/空事实按实际规则筛选。

## 限额、失败与缓存

[共享限额](../../apps/starter/config/constants/seo.ts)：来源总数32（内建来源预留）、并发4、批次200、50,000候选、16MiB轻数据、总 deadline 5秒。CMS 采用稳定 ID keyset，正文/fields 不参与枚举；raw nav/relations、summary、源定位、llms 排除及派生页都计同一预算。Blog 派生 selector 在创建页时受 remaining cap 保护，不能先展开无限派生数组。core 再做独立总量兜底。

失败/禁用/空/冲突各自有状态。deadline 后不再发新 batch；已经发出的请求可能结束，但结果不冒充完整目录。[预算状态投影](../../packages/saas-server/src/modules/content/sources/budget.ts)统一CMS前后阶段与文件枚举的失败码：超时为`deadline-exceeded`，字节/候选超限为`limit-exceeded`。公开 XML 与 llms 在来源不完整时 fail closed。单页 metadata 不为输出政策枚举全站。

构建同版 stamp 作为 configurationRevision/contentRelease；没有运行激活 revision。CMS 继续既有失效链与最终一致窗口；正文/机器/导航需要的缓存标签/TTL沿用已有缓存工具，门禁先于真实 CMS 导入。RSC 页面 throw 的精确 HTTP 状态仍取决于 Vinext 提交时机，不能把单元 fail closed 当成已证明的 503。

## 证据与交接

实际实施与命令保存在[主 Task](../../.controller/seo/implementation/content.md)及[MDX](../../.controller/seo/implementation/content/mdx.md)、[Blog](../../.controller/seo/implementation/content/blog.md)、[Docs](../../.controller/seo/implementation/content/docs.md)。

MDX 独立生产证据为 `/tmp/contentmdx-vemu-probe` 的 Worker receipt、原始 HTML/RSC、交互与闭包检查；dev receipt 单独证明编辑/新增/删除无 rebuild 更新。最小 Vinext 默认 cache 带 `node:fs` 是 probe 的上游基线，不能宣称整个 Worker 无 fs；本项目自定义 KV cache 的最终闭包由统一构建核对。

已完成的focused证据包括文件编译/路径/文本能力、Blog真实provider→SSR/alias、Docs真实provider→导航/路由/搜索、机器200/406/404/503和no-store。统一真实D1的`content-source`1项通过（1716ms，`/tmp/xsaas-admin-console-integration.log`），生产5000ms预算不变；整轮另有身份域fixture失败，不代表全integration通过。未自行运行共享根build/E2E/audit，未触碰18788、共享dist、root .wrangler/state或部署。S1–S9跨域、真实CMS与多模式浏览器/缓存的最终接受归[总控实施整合](../../.controller/seo/implementation/integration.md)；单个用例通过不代表整套交付完成。

CMS分组路径修复已吸收统一候选，hazu #26105报告变更后19项定向unit、真实D1来源1项（873ms）及typecheck-6通过。随后focused-2生产构建169.4s，hazu #27576确认真实sitemap200与Docs根页→分组→Introduction点击/阅读通过。真实D1来源用例仍是Blog轻枚举/tag/draft链，Docs链以这次独立浏览器结果为证。

分组缺译事实的语言冲突已改为仅真实候选与请求回退：两份定向unit共21项通过，限定三文件类型感知lint通过。覆盖真实source→完整目录、保留真翻译、空白标题翻译排除，以及全部启用非默认语言的回退身份/同basis/目录不变。核心空组canonical政策由sake独立交付，生产sitemap已在focused-2返回200。该轮Docs19项通过，组Markdown旧404断言收到实际406而失败，原证据保留；按统一unsupported合同补齐能力/机器状态单测、更新E2E为HTML200前置与406/错误码/no-store，定向30项通过。hazu #34466随后确认标准完整E2E中的公开SEO/Docs/cache/content通过；完整模式变体仍待统一执行。

hazu #34708完成标准生产构建的分组多语言观察：匿名经公开语言切换器与真实Getting Started链接访问en/es/zh，均200、noindex/follow、无alternate且不入XML；默认en为self-canonical，es/zh无canonical，正文div lang均en。admin inventory仅en真实候选、complete且无invalid诊断。证据位于`/tmp/xsaas-ga-acceptance-20261101/tmp/admin-visual/docs-empty-group-*`，脚本`/tmp/xsaas-docs-empty-group.mjs`。标准源的GA响应式新build复验及之后source-failure/mixed/pure变体由统一验收继续，不据此宣称全套接受。

## 可复现的来源切换

默认 `blog-cms` + `docs-cms`，现有已发布CMS记录与Docs导航保持。样例在 `content/blog/en/example.mdx` 与 `content/docs/{en,es,zh}/example.mdx`，默认全部 draft，不自动发布模板内容。

纯文件候选在隔离目录修改 `apps/starter/config/content-sources.ts`：Blog 来源替换为 `{id:"blog-files",kind:"mdx",root:"content/blog"}`；Docs 替换为 `{id:"docs-files",kind:"mdx",root:"content/docs",mount:"/docs/guides"}`；构建设置 `FEATURE_CMS_ENABLED=false`。将需要验证的样例显式改 published；Blog 补合法已发生的 quoted ISO publishedAt。当前样例 slug=example，公开路径为 `/blog/example`、`/docs/guides/example` 及各真实语言前缀，Markdown同路径追加 `.md`。保留 draft 则这些路径404。

混合候选可保留 Blog CMS，Docs 选择上述 `/docs/guides` 文件来源；CMS 能力 true。若同Docs集合需CMS并存，为CMS选不重叠 mount（例如`/docs/community`），既有CMS navigation resolvedPath必须实际已在该子树，不能靠mount暗改URL。普通启用代码参考 `/docs/api`、`/docs/api/errors`、`/docs/authentication`、`/docs/mcp` 始终可用。CMS与文件作者/tag registry分别维护，跨来源标签URL冲突明确拒绝。

每次模式/文件变化都重新构建；[E2E指纹](../../apps/starter/tests/e2e/e2e-environment.mjs)包含content配置、内容文件、tools/content与实际CMS/SEO构建值，不能复用旧模式dist。`FEATURE_SEO_INDEXING_ENABLED`独立控制部署索引政策，默认false；它不会代替CMS开关。根构建/浏览器由总控统一候选执行，不在开发工作区切换或覆盖用户实例。

仓库 E2E 的 seeded CMS 断言统一用[共享 fixture selector](../../apps/starter/tests/e2e/seed-fixtures.ts)匹配真实集合、来源与路径分区；全量 seed 计数/分页另要求未分区来源。代码 Docs 独立测试持续执行。具体 published MDX 由隔离候选注入并用临时 HTTP/浏览器脚本验收，不引入永久 fixture 环境协议。

CMS当前逐条高级SEO覆盖尚未支持：只读原生title、seoDescription、featuredImage与集合政策，未从任意fields猜noindex/sitemap/canonical。MDX/code可用显式PageSeoOverrides；CMS逐条高级字段/UI作为后续需求，不新增临时schema/迁移或第二数据库。
