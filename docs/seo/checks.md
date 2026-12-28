---
schema: document
description: SEO 检查当前实现、原生契约、证据边界与后续范围
---

# SEO 检查与工具

> [文档地图](../README.md) · [领域入口](README.md)

负责人`seocheck-kiki`。依据[提案](../../.controller/seo/proposal.md)、[模型S1–S9](./README.md)、[整合设计](./integration.md)及[当前实施交付](../../.controller/seo/implementation-delivery.md)。[设计Task](../../.controller/seo/tasks/checks.md)保留历史完成状态；[实施Task](../../.controller/seo/implementation/checks.md)记录当前支持和实测。本文描述已经落盘的首版实现及尚待整合验收的边界，精确字段以原生声明为准。

## 1. 责任与首版结果

检查回答“哪份输入、哪些目标、何时取得哪些响应、预期和实际有何差异、哪些事实无法验证”。core独占身份/目录/索引及预期SEO，内容域拥有来源/frontmatter，CMS拥有提交与清理事实。规则准入、公开可读、实际XML、最终HTML和官方收录是不同事实。检查不决定发布、修改noindex、清缓存或产生全站分数。

当前实现：纯规则、冻结输入、同步有界HTTP/XML/HTML/robots、Googlebot与Twitterbot响应、CLI及后台服务。没有历史库、异步runId查询、周期爬取、官方OAuth、任意URL爬虫或通用DNS客户端。CMS首版只取部署配置，无runtime CMS开关基准或每请求中央D1门禁。

```mermaid
flowchart LR
    Core[真实目录与核心SEO解析] --> Input[冻结输入]
    Input --> Rules[纯规则与来源诊断]
    Input --> Targets[目录内公开目标]
    Targets --> HTTP[有界HTTP与字节解析]
    Rules --> Report[差异 覆盖 观察时间]
    HTTP --> Report
    Report --> CLI[CLI JSON/文件]
    Report --> Admin[管理员同步操作]
    Official[官方平台独立证据] -.-> Admin
```

## 2. 唯一原生合同与数据来源

| 责任 | 唯一声明/入口 |
| --- | --- |
| 页面、来源、完整性及管理依据 | [pages/contracts.ts](../../packages/saas-server/src/modules/seo/pages/contracts.ts)、[policy/contracts.ts](../../packages/saas-server/src/modules/seo/policy/contracts.ts)；不复制core规则 |
| 输入、报告、问题、HTTP/XML观察和预算 | [checks/contracts.ts](../../packages/saas-server/src/modules/seo/checks/contracts.ts) |
| 输入投影、目标选择、陈旧比较 | [input.ts](../../packages/saas-server/src/modules/seo/checks/input.ts) |
| 不可信JSON/后台有界选择 | [seo-check.schema.ts](../../packages/saas-server/src/modules/seo/schemas/seo-check.schema.ts)，直接复用core schemas |
| 纯规则/完整计数/有界报告 | [rules.ts](../../packages/saas-server/src/modules/seo/checks/rules.ts) |
| 实际HTTP与响应比较 | [http.ts](../../packages/saas-server/src/modules/seo/checks/http.ts)、[responses.ts](../../packages/saas-server/src/modules/seo/checks/responses.ts)、[comparison.ts](../../packages/saas-server/src/modules/seo/checks/comparison.ts) |
| HTML/XML/robots语法 | [HTML](../../packages/saas-server/src/modules/seo/checks/parsing/html.ts)、[XML](../../packages/saas-server/src/modules/seo/checks/parsing/sitemap.ts)、[robots](../../packages/saas-server/src/modules/seo/checks/parsing/robots.ts)，消费者引用解析DTO |
| 管理员鉴权/一次prepare/限速 | [service.ts](../../packages/saas-server/src/modules/seo/checks/service.ts) |
| 可执行CLI | [packages/tooling/src/commands/seo-check.ts](../../packages/tooling/src/commands/seo-check.ts) |

`SeoCheckInput`的pages/resolutions来自同一`DirectorySnapshot`和`AdminDirectoryBasis.rows`，一一按CandidateRef匹配。未映射候选仍能规则检查；HTTP只接受已知、已发布、public、非application的路由。客户端只能传PageKey选择，不上传transport、URL、限额或完整管理依据。

`basis`保留rulesVersion、configurationRevision、contentRelease、来源state/revision、环境/域名、completeness和diagnostics。不以collectedAt或随机inputId冒充来源修订，不生成hash。输入上限10,000候选/10MiB；预算超额保留原basis并声明selection/omissions，不能把页面窗口伪造成完整目录。scope.total区分known与unknown。CLI cursor绑定inputId，换输入即失效，不支持服务端恢复。

问题只保存稳定ruleId、级别、目标/来源身份、短expected/actual与observationIds；机器标识不翻译。fatal/error/warning是确定问题，unverified是证据缺口。core诊断码原样保留，后台自行翻译界面标签。报告无私有cookie、Authorization、完整HTML或AST。

## 3. 调用与同步生命周期

```text
prepareAdminSeoCheckInput({selection?, basis?}) -> Promise<SeoCheckInput>
createSeoCheckInput({snapshot, resolutions, context, selection?}) -> SeoCheckInput
evaluateSeoRules({input, selection?}) -> SeoCheckReport
observeSeoSitemap({input, transport, limits, signal?}) -> Promise<SeoSitemapObservation>
checkSeoResponses({input, selection?, transport, limits, signal?}) -> Promise<SeoCheckReport>
runAdminSeoResponseCheck({pages}) -> Promise<SeoCheckReport>
runAdminSeoSitemapCheck() -> Promise<SeoSitemapObservation>
compareSeoCheckBasis({reportBasis, currentBasis, now?, displayUntil?}) -> {state,reasons}
```

prepare先管理员鉴权，再调用core`readAdminDirectoryBasis()`一次；同请求已取得basis直接复用，resolutions引用真实rows.seo。目录准备使用core的5秒/16MiB预算，HTTP另计8秒；action总时间不能宣称只有8秒。新检查重新读当前依据，不把旧报告当当前来源事实。

运行返回completed/partial/cancelled及coverage；错误输入/调用环境错误由调用方报执行失败。部分响应、来源不完整、未抽样链接/对端、预算耗尽均明确未验证。ReportId仅标识返回报告，不存在getReport或后台恢复。AbortSignal尽力停止后续只读请求，不撤销已经取得的证据。

同一轮URL/profile/Accept/响应上限复用一次观察。网络错误或429/502/503/504至多即时重试一次，跳转/重试均扣总请求预算，两次尝试证据保留。正值或不能解释的Retry-After不等待，返回retry-deferred；首版没有延迟重试队列。不重试SEO差异/解析错误/其他4xx。

## 4. 范围、权限和预算

| 边界 | 后台 | CLI |
| --- | --- | --- |
| 页面选择 | 最多8 | 默认调用方选择，最多2,000 |
| 总请求（含XML/robots/资产/跳转/重试） | 32 | 2,000 |
| 并发 | 2 | 4 |
| HTTP总时间/单次时间 | 8秒/4秒 | 180秒/10秒 |
| 跳转 | 5 | 5 |
| HTML/Markdown、XML、图片 | 2MiB、10MiB、5MiB | 同左 |
| 单轮保留的响应字节 | 16MiB | 64MiB |
| XML条目明细 | 200 | 50,000 |
| 报告明细 | 1,000问题且2MiB，完整严重度计数保留 | 同左 |

HTTP只取受配置canonical origin/base path约束的声明公开路由、机器端点与core声明资产。所有hop重新验证URL和本轮allowlist；未声明/private路径、跨站跳转、凭据、越界base path、非HTTP(S)和非法编码不跟随。XML里发现的loc不自动变成待爬目标。响应只保存白名单header和有界提取证据；不转发管理员请求cookie、Authorization、Host或任意header。正文读不完整时不判断“缺title/canonical”。

Worker复用现有global_fetch_strictly_public与平台fetch；非本机必须公开HTTPS。Node只允许与受信SITE_URL相同origin/base path，不实现DNS固定/自签证书豁免；它面向受信部署配置，不是接受用户域名的SSRF代理。直接私网IP被ipaddr拒绝。DNS到私网的强连接约束依赖部署网络，首版不宣称Node有Worker相同的网络保证。

本机预览必须由CLI显式`--origin`或后台部署配置SITE_URL指向localhost/127.0.0.1/[::1]，才能使用local transport。后台不接受client origin或APP_TEST_MODE绕过。canonical仍来自输入/site配置，本机fetchOrigin替换只影响实际连接。后台限速复用KV：管理员4次/分钟、站点20次/分钟；这是最终一致的防滥用信号，不是严格配额/锁。报告不写公共缓存。

## 5. 当前检查矩阵与实质限制

| 范围 | 当前实际检查 | 保留边界 |
| --- | --- | --- |
| 来源/规则 | core issues、失败/配置错误、目录预算诊断、indexable/sitemap内部矛盾 | 不重写frontmatter/准入；来源失败不当空目录通过 |
| sitemap | 实际GET status/MIME、namespace/DTD/XML、重复loc、站点范围、已知排除、lastmod/alternates、集合差异 | 完整目录+whole input+完整未截断XML才声称全量一致；selection/截断不推导全量missing；sitemapindex明确unverified，未实现分片遍历 |
| HTTP | 公开声明路由、状态/重定向、循环/范围/超时/取消/字节完整性 | draft/private/unmapped不抓取；外站重定向仅记未验证 |
| HTML/UA | 真实AST title/description/canonical/HTML+HTTP Link/hreflang、Googlebot和Twitterbot、Twitterbot head位置 | 读完整响应后解析，不执行JS；解析限额/长文本截取明确unverified，不把RSC/script内伪标签当meta |
| robots | 实际robots.txt按UA解析、HTML robots/crawler与X-Robots-Tag的noindex/nofollow | 404视为无文件，5xx/读取失败未知；Disallow不等于noindex；不承诺Crawl-delay调度 |
| JSON-LD | JSON语法、有界JSON Pointer摘要、已声明WebPage/Article等节点URL身份 | 未实现Google完整结构化资格/作者/FAQ可见性通用验证，复杂图继续复用已有json-ld/FAQ测试和人工检查 |
| 分享 | OG title/description/url/image与核心预期、声明站内图片status/type | Twitter字段可提取供证据，未做完整平台比较；图片未解码尺寸、外部图片不请求且unverified |
| Markdown | 声明alternate是否输出、HTTP状态/type/非空文本 | 未做多语言正文语义或HTML/Markdown全文等价证明 |
| 内部链接 | 所选页面真实链接复用已取得目标，确定404/410报错 | 不递归爬取；未抽样目标/fragment明确unverified，不宣称全站无断链/孤儿 |
| 内容/性能 | 空主内容warning；duration/响应header证据 | 不推断Google soft404，未集成Lighthouse/PSI/CrUX或硬编码性能评分 |

语言互返只能对实际样本作比较，core真实翻译关系才是期望；未抓对端不证明live reciprocal正确。日期缺省是否合法归core；实际XML字段与其期望比较，不用生成时间填lastmod。意外noindex/错误canonical是确定错误；规范信号正确仍不证明搜索引擎已采纳。

## 6. XML差异、陈旧与报告

actual XML来自HTTP字节，失败不回退builder。独立观测也复用原HTTP的redirects链，不再发第二次请求。xmlValid区分true/false/unverified，bodyComplete与entriesTruncated单列；保留totalParsed、cache header和采样明细。完整XML解析后即使只保留200条，仍保留解析总数，但明细截断时不声称集合完整比较。遇畸形XML可报fatal；未支持index/资源上限是unverified。

报告15分钟展示有效期基于finishedAt；不是存储TTL。deployment/rules/environment/domain/已知来源state或revision变化，或超过displayUntil均stale；缺来源修订或不完整依据为unverified。读取时间变化本身不使报告变旧。运行期间没有跨来源事务快照，不能证明发布在检查过程中未变化；管理员重查应重新prepare。

2MiB/1,000明细上限先保留计数，再截取证据；truncated/omissions标出丢失明细。不要将返回数组长度当全量问题数。下载报告由调用方保存；刷新/离页丢失当前UI报告。CLI JSON是一份完整机器报告，不能混入Vite诊断。

## 7. CLI与CI

```sh
pnpm seo:check -- --help
pnpm seo:check -- rules --input ./input.json --format json --output ./report.json
pnpm seo:check -- http --input ./input.json --origin http://127.0.0.1:8787 --limit 8 --format json
```

支持rules/http、input/origin/limit/cursor/format/output/fail-on；命令行 > SEO_CHECK_*环境 > 默认。精确选项见`--help`。帮助不加载来源/网络。manifest是调用方从真实prepare/create取得的冻结输入，不存在自动导出全站/来源凭据命令。CLI用Node parseArgs和无监听Vite SSR loader，只加载纯模块，不导入鉴权/CMS服务或根构建插件，finally关闭loader。

退出：0=选择范围内完成且未达到失败阈值；1=已确认fatal/error（或fail-on warning）；2=参数/输入/不支持版本；3=部分/截断/未验证或I/O/执行失败；130=SIGINT。已确认问题和partial并存优先1，取消优先130；有报告时仍返回完整JSON。output同目录临时文件完整写入后link发布，目标已存在不覆盖，失败清理自己的临时文件。

CI直接复用既有test:unit采集的检查/CLI/解析fixtures，不新增构建。根[部署workflow](../../.github/workflows/deploy.yml)的共享编辑、实际preview E2E和最终artifact由noka统一；本域没有擅增生产扫描或第二套浏览器runner。后台真实路径/E2E由bonu与noka汇合。可选脱敏报告artifact建议7天保留，尚未实现自动artifact上传；不能将建议写成已有能力。

## 8. 后台和验证责任

后台action/schema只接有界PageKey（pages）或空输入（sitemap）；service自身鉴权与限速。目录规则、实际XML和所选HTML分开显示。普通读取不发全站HTTP。后台只保留当前会话报告，丢响应后显示未取得并重查，不显示仍在后台运行或可用runId恢复。UI/catalogs/迟到响应处理由[后台域](./admin.md)拥有。

本域[输入/HTTP测试](../../packages/saas-server/src/modules/seo/checks/tests/responses.test.ts)、[CLI子进程测试](../../packages/tooling/src/commands/seo-check.test.mjs)、[解析fixtures](../../packages/saas-server/src/modules/seo/checks/parsing/sitemap.test.ts)证明对应有界行为；实际命令、通过/失败和Worker探针写[实施Task](../../.controller/seo/implementation/checks.md)与子Task。mock鉴权/provider单元测试只证明组合，不能当真实D1、部署缓存或完整发布链路。

总控拥有lint/typecheck/unit/Vinext/integration/E2E及fallow audit最终验收。本域不抢共享build/state/端口；没有运行生产全站抓取、发布/迁移、Search Console/Bing账号查询或跨colo验证。真实提供方没接通时保留未完成，不以纯fixture或编译通过替代集成。

## 9. 官方工具与有限技术补充

官方文档是依据，工具结果必须记录工具版本、所测 URL、时间、环境和授权范围。下表外部 API 均未接线，不把“可集成”写为“已取得数据”。

| 工具/官方依据 | 采用方式、权限与限制 |
| --- | --- |
| [Next metadata](https://nextjs.org/docs/app/getting-started/metadata-and-og-images)、[sitemap](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) | 保留 Metadata/metadata routes 的既有输出协议；官方说明动态 metadata 流式及 Twitterbot/Slackbot/Bingbot 等 UA 特例。Vinext 的同等行为仍须单独验证，不额外引入 next-seo 或另一套 head 管理。 |
| [Google sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)、[noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)、[语言](https://developers.google.com/search/docs/specialty/international/localized-versions)、[结构化政策](https://developers.google.com/search/docs/appearance/structured-data/sd-policies) | 作为 loc/lastmod/50,000 URL/50 MB、可抓取 noindex、真实互返语言和可见内容语义的依据。sitemap 不保证抓取/索引；Google 不使用 priority/changefreq；不能用 Rich Results Test 的通过保证富结果展示。 |
| [Search Console URL Inspection](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect)、[配额](https://developers.google.com/webmaster-tools/limits) | 首版只提供官方入口，管理员自行验证站点/提交 sitemap。后续 API 必须有 OAuth 及对应 property 权限，使用最小 `webmasters.readonly`；inspection 查询 Google index 中版本，不等于 live test/申请索引。2026-11-01 官方值为每站 2,000 次/日、600 次/分钟，每 project 10,000,000 次/日、15,000 次/分钟；实施时重核并做有界批次，不全站每页轮询；429/撤权显示 unavailable。 |
| [Bing Webmaster API](https://learn.microsoft.com/en-us/bingwebmaster/getting-access) | 首版外链；官方支持 OAuth 2.0（推荐）或 API key，用户必须有相应站点权限。凭据在服务器 secret，不能将平台密钥发给浏览器；与 Google 状态单列，不互相推断。 |
| [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview) | 开发/CI 手动或单独 opt-in lab 任务，记录 Chrome/设备/节流/样本；复用 Chrome DevTools 或官方 CLI，不引入 Worker runtime。审计建议不作为整个站点、真实用户或索引通过证据。 |
| [PageSpeed Insights](https://developers.google.com/speed/docs/insights/v5/get-started) | 后续可按需查询公开 URL，官方允许无 key，自动化频繁查询推荐 API key 并受配额约束；明确 URL 会发送到 Google。2026-11-01 官方已说明计划停止 PSI 的 CrUX field 数据，推荐 CrUX/CrUX History API，因此 future field 集成直接评估相应官方 API；Lighthouse lab 另列，field 缺样本不判失败。首版未查询站点数据。 |
| [Screaming Frog](https://www.screamingfrog.co.uk/seo-spider/pricing/) | 桌面工具由运营自用；免费版最多 500 URL，更多及高级功能需要 licence。JS 渲染/定时/导出能力按当期授权核对，不把商业二进制或 licence 打包进模板、CI。外部爬虫报告不能替代本项目准入规则。 |

HTML使用现有unified/rehype-parse，JSON-LD使用JSON.parse；实际安装并直接使用saxes@6.0.0（ISC，xmlchars）和robots-parser@3.0.1（MIT，无运行依赖）。解析器职责、内部上限与fixtures均在[parsing原生目录](../../packages/saas-server/src/modules/seo/checks/parsing/html.ts)。XML拒绝DTD/外部实体，不改变core的Next/Vinext sitemap serializer。Node与workerd证据分别记录在[解析Task](../../.controller/seo/implementation/checks-parsing.md)，不能相互替代。

本轮官方资料获取情况在[Task](../../.controller/seo/tasks/checks.md)记录。能读取官方文档只验证资料依据，不验证工具集成、授权或实际站点；网络失败的资料保留未核验状态，实施者需补核对具体 quota/平台行为。

## 10. 后续交付

C1输入/规则、C2真实HTTP/解析、C3CLI、C4后台服务已有原生实现，C5真实内容/CMS/输出与后台闭环由提供方和总控联合验收；当前证据见实施Task。原先C1–C6是设计分解，不等于已完成所有目标矩阵。

C6历史、离页继续、周期任务和官方OAuth明确不在首版。只有出现真实需求及新授权后，再决定必要的运行事实、保留和scheduler/R2组合；当前不预建表、lease/attempt框架、通用outbox或永久回执。官方平台仅入口/独立证据，收录状态始终unknown直到取得对应平台实际数据。
