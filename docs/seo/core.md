---
schema: document
description: 跨来源页面事实、目录、SEO 规则及原生输出的实际合同与支持边界
---

# SEO 核心

> [文档地图](../README.md) · [领域入口](README.md)

拥有者：`seocore-sake`（hcom `sake`）。入口为[体系模型](README.md)、[提案](../../.controller/seo/proposal.md)和[当前实施范围](../../.controller/seo/implementation-delivery.md)。[设计 Task](../../.controller/seo/tasks/core.md)保留完成历史；代码、验证与剩余工作记录在[实施 Task](../../.controller/seo/implementation/core.md)。本文件说明语义与选择，字段/签名以链接的 TypeScript 原生声明为唯一来源。

## 1. 职责与当前范围

核心负责来源中性的页面身份、目录完整性、冲突、SEO 纯决策、管理投影及 metadata/sitemap 映射。内容域负责实际 list/read、正文、导航、Blog/Docs 路由与来源配置；CMS 负责写入、发布和撤回；checks 负责实际响应观测；后台组合授权后的同一依据。核心不增加页面数据库、不接管编辑或正文渲染。

首版 CMS 是构建/部署开关，来源拓扑由 `apps/starter/config/content-sources.ts` 决定；无 runtime activation revision、每请求 D1 开关读取或即时停用协议。索引资格由[独立部署常量](../../apps/starter/config/seo.ts)明确启用，默认关闭，不能由 Host/NODE_ENV 猜测生产。动态 CMS 停用、检查历史/周期任务、通用恢复工作流和未触发容量的 sitemap 分片均不在首版。

旧实现的“采集时按 sitemap 开关过滤、默认语言发现所有条目、最新日期胜出、无日期补 now”已从核心公开目录和 sitemap 路径移除。公开清理与搜索索引资格各自消费同一目录；来源失败不能伪装成完整空集合。

## 2. 模块与数据流

```mermaid
flowchart LR
  Sources[内容域：code / MDX / CMS] -->|PageFacts + sources + diagnostics| Directory[pages：目录与授权投影]
  Config[部署与集合配置] --> Policy[policy：纯 SEO 决策]
  Directory --> Policy
  Policy --> Metadata[Next Metadata]
  Policy --> Sitemap[Next sitemap XML]
  Sources --> Read[同一 ContentRead]
  Read --> Graph[OG / JSON-LD]
  Policy --> Graph
  Directory --> Purge[未按索引过滤的清理路径]
  Directory --> Admin[后台与 checks 的同一 basis]
```

| 原生位置 | 职责与消费者 |
| --- | --- |
| [pages/contracts.ts](../../packages/saas-server/src/modules/seo/pages/contracts.ts) | PageKey/CandidateRef/PageFacts、来源状态、目录与管理结果；content/admin/checks 共同使用 |
| [pages/identity.ts](../../packages/saas-server/src/modules/seo/pages/identity.ts) | 有界路径校验、内部结构化键、唯一公开路由 owner 谓词；Vite 配置也可直接复用 |
| [pages/directory.ts](../../packages/saas-server/src/modules/seo/pages/directory.ts) | 事实校验、去重/冲突、分页前过滤/树聚合、清理路径并集 |
| [pages/service.ts](../../packages/saas-server/src/modules/seo/pages/service.ts) | 授权读取、请求内复用、最终管理行预算、单页面 SEO 组合 |
| [policy/contracts.ts](../../packages/saas-server/src/modules/seo/policy/contracts.ts)与[resolve.ts](../../packages/saas-server/src/modules/seo/policy/resolve.ts) | 输入依据、稳定原因码和纯政策；不读来源 |
| [output/metadata.ts](../../packages/saas-server/src/modules/seo/output/metadata.ts)与[sitemap.ts](../../packages/saas-server/src/modules/seo/output/sitemap.ts) | 原生输出映射；不再解释来源规则 |
| [seo.schema.ts](../../packages/saas-server/src/modules/seo/schemas/seo.schema.ts)与[constants/seo.ts](../../apps/starter/config/constants/seo.ts) | 有界输入与模块限额；checks 直接复用 schema |
| [content/contracts.ts](../../packages/saas-server/src/modules/content/contracts.ts)与[directory.ts](../../packages/saas-server/src/modules/content/directory.ts) | 内容域供应完整来源组合；核心不 import CMS/MDX 私有查询 |

同进程函数直接调用，不建容器、SDK/RPC 或事件总线。合同文件不 import 数据库、Next 运行时、Cloudflare、来源读取或 checks。公开路径不静态加载 auth/D1；管理员 guard 在实际管理入口动态 import，仍先鉴权再读取来源。

## 3. 身份、目录与管理合同

`PageKey` 是 locale-free pathname + URL locale；移址得到新的 PageKey。`CandidateRef` 是稳定来源记录引用 + 内容语言，和可变 slug/path 分开；未映射、草稿也保留身份。`translationGroupId` 只连接真正等价的翻译，不按标题/slug 猜测，翻译使用不同 slug 合法。每个候选只枚举一行，请求时 fallback 不增造真实翻译。

路径保留大小写与 Unicode 拼写；拒绝 query/hash、空白/控制字符、反斜线、双斜线、尾斜线（根除外）、坏转义、一次解码后的点段/嵌入斜线。内部 key 只解码一次以识别编码别名，不重新编造 URL 或语言前缀。

PageFacts 把 publication、access、route、contentPresence 与 SEO overrides 分开。route 明确 served-real、served-fallback（带真实 target）、redirect、not-found 或 unmapped。`contentPresence=unknown` 表示轻量列表没有正文证据，不能当空；只对已证明为空的集合页类型施加 empty 限制。

目录保留来源状态 complete/disabled/failed/configuration-error；disabled 只表示部署拓扑未选择。读取诊断是全局 incomplete 证据，不能藏进某个来源而遗失。公开目录只保留 published/public 事实，仍保留 noindex、sitemap-excluded、redirect 和 not-found 的已知路由。内容发现的显式 llms-exclude 候选以小名单随同一次 public basis 读取返回、校验并计入预算，不改变索引政策，也不再次读取 store。管理目录保留非公开与未映射事实；来源定位只存在受权投影。

重复同候选同事实幂等；同候选相互矛盾的事实产生 invalid_facts。真实 URL owner 统一调用 `isPublicRouteOwner`：published/public/served-real、来源启用且 URL/内容语言启用。草稿、私有、禁用来源和 fallback 不占真实 URL，不能让管理目录中的草稿误伤实际公开页面。同一路由多个 owner 或同翻译组同语言多个真实成员明确冲突，不按时间选胜者；记录冲突候选，不展开平方大小的重复冲突行。

管理入口为 `readAdminDirectoryBasis`、`readAdminInventory`、`readAdminPathChildren`、`readAdminPage`；准确签名见 service。树参数是 `parentPath`。basis 含 directory/context/rows，仅服务器内部使用；客户端只接当前窗口/详情。RSC 读取用 React cache 去重；非 React action 同时组合表/树/checks 时显式只读一次 basis，交给纯 selector，不依赖 React cache 的跨上下文行为。

筛选先于分页；路径树从所有匹配候选聚合下一层节点，再对节点分页。`/docs` 不匹配 `/docs-other`。当前节点和 unmapped 单独计数。total/filteredTotal、可索引/sitemap 计数在 incomplete 时都是 unknown + observed 下界；complete/conflicted 才能给 known。排序稳定按路径与结构化候选键；分页窗口不改变总数/树节点数。

详情只有完整目录缺少候选才返回 null；不完整且未找到则抛可重试来源失败，不能当不存在。定位信息经 schema 限制：CMS 编辑路径必须在 `/admin/cms` 下；仓库路径是有界相对路径，无上级目录/协议/控制字符。不直接渲染外部编辑 URL。

## 4. SEO 决策合同

`resolvePageSeo({page,group,context,requestVariant?})` 用已读 ContentRead，不重新枚举全站；`resolveDirectorySeo({pages,context})` 建共同索引后批量解析。准确结果见 `SeoResolution`，稳定原因/问题码由合同的运行时数组派生类型，schema 不另抄枚举。

| 决策层 | 规则 |
| --- | --- |
| 环境、来源、访问、发布和路由 | 非生产或未明确允许索引、禁用/冲突、非公开、非 published、未映射/跳转/错误/fallback 均不能成为规范索引页 |
| Canonical | 使用配置站点 URL 和现有 locale URL 工具；非法 URL、未证实的站内目标、冲突目标不发布；明确站外 canonical 需理由 |
| 集合与页面 | 集合 deny/exclude 是上限；页面 allow/include 不能绕过。noindex 与 sitemap exclusion 各自留原因 |
| 内容类型 | search/query 不索引；application/search 不进 sitemap；empty 限制只用于 listing/tag/author/docs-group/search，文章 unknown 不要求读全文 |
| 分页 | 后续页 self-canonical，可索引但不进 sitemap；非法页号不造规范页 |
| Canonical 指向别页 | `indexable=false` 且不进 sitemap，但仅 canonical.other 不机械 noindex，允许搜索引擎处理 canonical |
| 展示 | 标题/描述/社交图/真实语言/日期/Markdown alternate 同一结果；无证据字段省略 |

`indexable` 表示规范索引候选资格；robots 是具体抓取提示，二者不强制等同。metadata 的 googleBot 与 robots 同政策，不继承父层 index。结果同时保留 indexReasons、sitemapReasons 与独立 issues，checks 的实际 HTTP findings 不混入核心目录筛选码。

## 5. 输入与计算上限

| 边界 | 首版上限与失败 |
| --- | --- |
| 来源 | 32；每批 200，最多 4 个来源并发。内容域拥有分页、轻量投影与失败状态 |
| 目录 | 50,000 候选、5 秒 deadline、16MiB 累计 UTF-8 轻量投影，不读正文 |
| 最终投影 | 核心将事实、来源诊断、定位、冲突、context 和最终 SEO 管理行计入预算；保留的 directory.pages 与 rows 成对，超限明确 incomplete |
| 输入字段 | path/URL 2048；字符串/数组使用现有领域常量，schema 叶节点有上限；分页 limit 使用后台统一上限 |
| Sitemap | 50,000 URL、50MiB XML；超限 unavailable，不截短、不提前分片 |

deadline 传入来源读取并在事实/投影之间检查；Promise.race 为 hanging 来源给出失败，晚到结果不升级成成功。同步 policy 段和已在途 D1 不能被强行取消；返回时仍会检查耗时，不宣称已取消查询。预算到期停止继续保留/启动工作，不用 checks 的 10k 检查预算裁短目录后冒充完整。

## 6. URL、语言与请求变体

Canonical 用配置 `SITE_URL`，从不信任请求 Host。生产远端要求 HTTPS；显式配置为现有 LOCAL_HOSTNAMES 中的精确 loopback 主机时允许 HTTP，仍须单独启用索引。站内 canonical/fallback 目标必须有唯一真实页面证据；单页调用的 group 若含跨组目标，必须同时提供目标事实，hreflang 仍只选本 translationGroupId。单页目标证据不足则返回 canonical.invalid，不能猜测站内任意路径可访问。

hreflang 只含真实、启用、可索引且 self-canonical 的同组成员；默认语言真实成员存在才有 x-default。没有默认语言的独立文章合法，不捏造默认 URL。fallback 自己 noindex，canonical 指真实语言目标，不能作为新翻译成员；目标自己的语言集合可被引用。双语 slug 不同按各自实际路径输出，不能靠给一个 slug 加前缀推导。

Docs 分组只枚举默认语言和确有标题翻译的真实候选；缺译请求从同次读取的默认组投影 fallback，保留默认候选身份与内容语言，不向目录增加重复行。真实组没有正文时仍为 `contentPresence=empty`、noindex 且不进 sitemap。若请求 fallback 的目标是同翻译组唯一真实、公开可读的 empty docs-group，且通过来源/语言/发布/冲突/显式政策与规范目标校验，则省略 canonical，不产生 URL 错误；保留 fallback 和 empty 原因。普通 canonical 指向 empty 集合页仍拒绝；缺失、跨组、草稿、私有、禁用、冲突或显式 deny 的目标不享有此例外。

等价 query 变体 canonical 到明确基页，distinct-results 不继承首页 canonical；重定向变体按已知目标处理。404/410、unmapped 与 redirect 不能继承根首页 canonical 或 Markdown 能力。首页/privacy/terms/feedback、4个代码 Docs 和 `/docs` 根通过 [buildDeclaredPageMetadata](../../packages/saas-server/src/modules/seo/output/declared-page.ts)只读取本路由的声明语言组，使用同一政策与 mapper；`STATIC_PUBLIC_ROUTES`/`DocsPageRoute` 的可选 PageSeoOverrides 是唯一声明，terms 是公开可索引但 sitemap-exclude 的实际例子。代码 Docs 使用独立 code-docs 集合，内容 docs.enabled 关闭不抹掉仍可服务的代码页。未声明页面扫描本轮未实现，检查不能声称发现漏登记。

旧 [i18n metadata helper](../../packages/saas-vinext/src/utils/i18n-metadata.ts)仍服务代码页，已统一修正缺默认成员时的伪 x-default；Blog/Docs 用统一 mapper。

## 7. Sitemap、来源失败与清理

[build-sitemap](../../apps/starter/host/src/app/build-sitemap.ts) 仅动态读取公开 basis，再调用纯 artifact builder；成功仍用已有 remote cache/tag。每个真实语言规范页一个 XML 行，可选 lastmod 与同组 alternates；不依赖 CMS 独立语言批查，不选 latest-wins。XML byteLength 对照安装版 Vinext serializer 的真实转义、命名空间、空白和 UTF-8；不拿 JSON 字节冒充 XML，不新增 XML 库。

artifact 返回 ready 或 unavailable，包含配置/内容依据与来源失败；任何 incomplete、冲突、非法 SEO 或容量超限都不输出部分成功。失败抛 Error 并在 cause 保留 code/retryable/sources；真实 Vinext metadata dispatcher 会将异常抛出请求 handler，总控 Worker 仅对 sitemap 捕获并给 503、no-store、Retry-After:60。成功边缘 300s、must-revalidate、无 stale；这些 header 的唯一拥有者是总控 [Worker](../../apps/starter/host/worker-entrypoint.ts)。不宣传跨层即时一致或旧浏览器响应即时撤回。

日期只来自 source-content/reviewed-date/derived-content 的修改事实；无效、未知、未来日期不造 lastmod，不用采集时间、部署时间或 createdAt 兜底。静态页没有内容修改证据即可省略；派生列表的日期由内容域从其实际成员产生。

[collectInvalidationPaths](../../packages/saas-server/src/modules/seo/pages/directory.ts) 取 before/after/knownPaths 并集，保留旧路由、noindex、unlisted、分页、重定向和删除前身份，不调用 sitemap 过滤。[旧公开收集入口](../../packages/saas-server/src/modules/seo/sitemap/public-pages.ts)仅向系统清理投影同一公开目录的路径，无第二套 CMS 采集或日期规则；incomplete 抛错使清理报告保留部分失败。历史已删除路径须由 CMS known paths/发布前事实供应，当前公开目录不能凭空恢复。

## 8. Metadata、OG 与 JSON-LD

[Metadata mapper](../../packages/saas-server/src/modules/seo/output/metadata.ts) 输出完整嵌套 openGraph/twitter/robots/alternates，标题用 absolute 防重复模板；清除根层首页 canonical/文案，日期与 Markdown 能力按结果省略。文件约定叶 OG 与显式 social image 的优先级用安装版 Vinext 的实际 head 合并验证，不能用空 images 键意外屏蔽叶图。

Docs [OG](../../packages/saas-server/src/modules/seo/og/content-og-image.tsx)读内容域同一个 resolveDocsRoute/ContentRead，最终标题/描述与真实正文语言来自统一 SEO 结果；草稿、缺失、重定向、源故障回退为节卡，不泄露内容。所有卡保留 navigation/redirect/collection purge handles，fallback 卡也能被后来发布撤回。Blog OG 位于内容域 [content/blog/og.ts](../../packages/saas-server/src/modules/seo/og/blog-og-image.ts)，由 Blog 同一读取/列表/facet 合成并复用既有 renderer；原共享函数已移除。

[基础 JSON-LD](../../packages/saas-server/src/modules/seo/json-ld.tsx)继续负责安全序列化与固定实体 ID；不新增 graph 框架。[Blog graph](../../packages/saas-server/src/modules/seo/blog-json-ld.ts)接受 ContentSummary/Read、多作者与标签；只有真实 publishedAt/modified 才输出日期。[Docs graph](../../packages/saas-server/src/modules/seo/docs-json-ld.ts)接受中性路径/标题/描述/trail，根路径可显式传 rootPathname，不再读取 CMS 导航配置。fallback 由路由传真实 contentLocale/target 路径；graph 只描述同次渲染可见正文、作者、标签、章节，不虚构评分/发布日。

## 9. 验收与证据口径

| 反例/场景 | 必须成立 |
| --- | --- |
| 文章 unknown、noindex 或 sitemap-excluded | 事实保留，消费方分别决定，清理不能漏 |
| 只有非默认语言 / 不同 slug 翻译 / fallback | 无假 x-default，各真实语言 self-canonical，fallback 不变成翻译 |
| 多来源同路径 / 同语言组多 owner | 明确冲突，无日期胜者；管理草稿不能误伤 published |
| 来源故障、超时、预算耗尽 | incomplete/unknown，不变完整空集合或缓存成功 sitemap |
| 表格一页 / 树一页 | 所有匹配候选先聚合，total 与树不依赖当前窗口 |
| metadata 根继承 / 叶 OG 文件 | 清首页字段，叶图可实际出现在 head，无重复 title 模板 |
| CMS 发布/移址/撤回 | before+after+known 并集清理，独立于索引/sitemap政策 |

本域证据以实施 Task 的实际命令结果为准。首次模块交付151项定向测试通过、2项按配置跳过；其中policy 59项，output 对照实际 Vinext head、XML serializer 和 dispatcher，定向type-aware lint与加载项目ambient的小tsconfig检查通过。随后empty Docs组补修的policy/sitemap两文件74项通过、受影响lint通过；最终聚焦类型检查仅剩外域API contract-routes诊断，完整检查仍待总控收敛。单元 fixture 证明规则边界，不能替代真实 D1、MDX 构建、HTTP 或浏览器旅程。全仓 lint/typecheck/unit/check:vinext/integration/E2E/fallow audit 与 S1–S9 集成由总控串行完成，未完成不得写已验收；部署与官方搜索引擎状态不在本轮证据内。

## 10. 实施归属与剩余集成

| 单元 | 实际拥有者 / 位置 | 验收接收方 |
| --- | --- | --- |
| CORE-1 事实/身份/schema | sake，pages/contracts、identity、seo.schema | content/admin/checks 实际 import |
| CORE-2 目录/管理投影 | sake，directory/service | admin 的目录/树/详情与 checks 同依据 |
| CORE-3 纯政策 | [beta Task](../../.controller/seo/implementation/core-policy.md)，policy/resolve | content/output/checks |
| CORE-4 原生输出 | [deri Task](../../.controller/seo/implementation/core-output.md)，output 与 build-sitemap | noka 的 Worker/HTTP 集成 |
| CORE-5 OG/graph 接线 | sake 的 Docs graph/OG；内容域 Blog 中性 graph/OG与路由 | content 与整合旅程 |
| CORE-6 清理与模型 | sake 的未过滤路径投影；CMS/总控负责真实发布/缓存链 | CMS 与 noka |

共享模型/README、Worker/cache、最终验证与部署配置由总控维护；本领域不覆盖共享写窗。后续动态 CMS 开关或 sitemap 分片如成为真实需求，另立范围与验收，不反向扩大当前首版。
