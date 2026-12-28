---
schema: document
description: 独立 SEO 工作台的对象导航、查询投影、来源定位与检查操作设计
---

# SEO 管理工作台

> [文档地图](../README.md) · [领域入口](README.md)

本设计细化[已确认提案](../../.controller/seo/proposal.md)中的后台部分，消费[共享模型及 S1–S9](./README.md)。领域负责人及模块主控是 `seoadmin-bonu`；[设计Task](../../.controller/seo/tasks/admin.md)保留历史完成状态，当前代码与验证见[实施Task](../../.controller/seo/implementation/admin.md)。当前首版以[精简实施交付](../../.controller/seo/implementation-delivery.md)为准：CMS仅构建/部署开关；新增SEO界面复用现有Ant Design/Pro；不增加runtime中央键、检查历史或通用恢复工作流。场景承诺仍归共享模型，不建立另一套SEO规则。

## 1. 工作范围与现状依据

管理员/运营的核心工作是：找到页面或尚未获得公开路径的内容，解释它为何未进入 sitemap，定位修改来源，并检查公开结果。站点开发者还需要发现 metadata 缺项、来源配置错误和路径冲突。首版沿用平台管理员权限，不额外引入 SEO 角色或团队级页面目录；运营人员须具有现有管理员身份。

| 已核查源码 | 可复用事实与限制 |
| --- | --- |
| [管理员布局](<../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/layout.tsx>)、[页面鉴权](../../packages/saas-vinext/src/utils/auth-redirect.ts)、[动作鉴权](../../packages/saas-vinext/src/utils/auth.ts) | 页面调用 `requireAdminOrRedirectHome`；动作独立调用 `requireAdmin`。布局不能代替 Server Action/查询入口的权限检查 |
| [后台导航](<../../packages/saas-admin/src/features/_components/admin-sidebar.tsx>) | CMS 是已有分组；SEO 应独立成为同级入口，CMS 关闭时仍保留 |
| [分页 hook](<../../packages/saas-admin/src/features/_components/use-admin-table-pagination.ts>)、[字段](../../packages/saas-server/src/contracts/schemas/fields.ts)、[常量](../../apps/starter/config/constants.ts)、[统一后台结构](../admin-console/README.md) | 已有 nuqs 页码、页大小、默认 10/最大 500。后台表格采用AntD并复用输入约束，不复制另一份分页常量；SEO 以核心的 offset/limit 查询并显示本次目录依据 |
| [CMS 集合页](<../../packages/saas-admin/src/composition/features.ts>)、[内容表](<../../packages/saas-admin/src/features/cms/[collection]/_components/cms-entries-table.tsx>) | 编辑 URL 为 `/admin/cms/{collection}/{entryId}`；导航关系依集合/slug 识别。不能拿公开 slug 当数据库 ID 拼编辑链接 |
| [CMS 清理报告](../../packages/saas-server/src/modules/cms/cache/cms-cache-purge-report.ts)、[系统动作](<../../packages/saas-server/src/runtime/http/browser/operations/administration/system.ts>) | 已有清理成功/失败/未配置反馈，不能证明实际 XML 更新或全球缓存同步。SEO 不复制整站清理动作 |
| [配置边界](../../apps/starter/config/README.md)、[配置后台](<../../packages/saas-admin/src/features/config/screen.tsx>) | SEO只读部署配置并给修改位置/重建说明；首版不依赖中央runtime activation，也不拥有开关写入 |

本轮只读源码，未启动应用、浏览器或扫描线上站点；以上是实现依据，未称为部署验证。

## 2. 对象、事实与管理动作

| 对象与关系 | 唯一事实所有者 | 后台使用方式 |
| --- | --- | --- |
| 候选、来源引用、页面身份、语言组、目录依据 | [核心设计](./core.md)；来源定位由[内容设计](./content.md)供给 | 有路径候选关联页面；未映射内容仍能被定位；冲突保留每个来源，不能按 URL 去重隐藏 |
| metadata、canonical/语言关系、indexable、sitemap 决定及原因 | 核心 | 引用解析结果；筛选与解释使用同一决定，不在 UI 写准入谓词 |
| 来源能力、CMS 提交与后处理结果 | [CMS 设计](./cms.md) | 只展示可获得的提交凭据及效果；历史缺记录显示“未记录”，不按当前行反推过去清理成功 |
| 检查、问题、实际 XML/HTTP 观测及展示新近性 | [检查设计](./checks.md) | 同步取得并呈现报告、有界重新检查；无服务端历史，不新建后台检查数据库或私有 fetch 爬虫 |
| 列表选择、筛选、路径浏览、页码、返回位置 | 后台 | URL 状态；仅对本次管理工作有效，不成为公开页面事实 |

四项事实并排比较，不画成保证完成的流水线：

| 界面字段 | 能回答的问题 | 缺数据时 |
| --- | --- | --- |
| 规则预期 | 当前目录依据下是否允许索引、是否应列入 XML，为什么 | 来源不完整/冲突时保留核心的未知/拒绝及原因 |
| 实际 XML | 某次读取的 XML 中是否发现这个绝对 URL | 未读取、失败、过期或未完整解析时为“无法判断”，不能视为“不在” |
| 页面响应检查 | 某时某地点实际 HTTP/HTML 是否符合预期 | 未检查、部分完成、失效依据分别显示 |
| 官方收录 | 搜索平台是否报告该 URL 已收录 | 首版恒为“未接入官方数据”；提供已配置站点的官方工具入口，不显示推算百分比 |

每项显示自己的依据/观测时间。站点生成时间、内容 lastmod、CMS 提交时间、XML 抓取时间互不替代。`Age` 等缓存字段只有观测实际提供时才显示，缺失写“未提供”；后台不编造 XML 生成时间或全站同步状态。

## 3. 信息架构与连续工作路径

所有路径放在既有 `[locale]/(app)/(admin)/admin/seo` 下，示例省略 locale 前缀。管理 URL locale 决定界面语言；筛选的内容语言独立，不随界面切换被改写。服务端取 `@xsaas/saas-vinext/i18n/server.ts`，客户端取 `@xsaas/i18n/client.ts`，`Link/redirect/useRouter` 取 `@xsaas/saas-vinext/i18n/navigation.ts`；公开 URL 直接消费核心结果，使用既有 URL 工具保留站点 base path，不另拼 locale、不写 locale cookie。

| 路由 | 回答的问题 | 上下文与常用动作 |
| --- | --- | --- |
| `/admin/seo` | 当前目录可信吗，先处理什么 | 来源能力/失败、完整性、规模/覆盖、当前规则问题；摘要链接带筛选进入列表，显示计数范围。首次打开没有“全站最近检查” |
| `/admin/seo/pages` | 要找哪一个页面或未映射候选 | 默认列表；切换路径树；搜索/过滤；选择后进入详情，保留目录依据和返回条件 |
| `/admin/seo/pages/detail` | 此对象为什么如此，去哪里修，检查过什么 | 稳定候选引用深链；冲突也可分别打开；并排预期/实际/检查/官方信息，来源跳转与单对象检查 |
| `/admin/seo/sitemap` | 当前 XML 与规则预期有什么差异 | 预期条目、本页实际 XML 观测、差异和来源范围；打开公开 XML/下载当前报告、主动检查 XML |
| `/admin/seo/checks` | 当前选择有哪些规则问题，主动检查发现什么 | 规则问题、当前会话报告两种视图；报告范围/严重度/规则筛选与本地明细分页；关联候选/证据，无运行历史页 |

`pages/detail` 使用 `kind/sourceId/recordId/contentLocale` 四个独立查询字段无损表达核心 `CandidateRef`，复用其字段校验器；路径仅是显示/搜索字段，不作为第二身份。不把四字段拼出另一 ID，也不接受任意 JSON 目标。输入被删除、来源已关闭或目录已换代时展示原目标与变化说明，禁止悄悄改选同名页面。检查报告只有 `reportId` 标识，没有可查询 run ID，不出现在可恢复深链里。

```mermaid
flowchart LR
  O[概览：目录完整性与待处理范围] -->|筛选链接| L[页面列表 / 路径树]
  L -->|稳定候选引用| D[详情：预期与实际对照]
  D -->|定位信息| S[所属 CMS / 仓库文件 / 部署说明]
  S -->|原 URL 或浏览器返回| D
  D -->|有界同步检查| C[原页内报告与问题]
  C -->|问题关联目标| D
  X[Sitemap：预期 / 实际 / 差异] --> D
  X --> C
  I[问题视图] --> D
```

边表示导航或明确动作，不表示发布必然进入 sitemap。检查结果就地展开，图中的报告不是可恢复历史页；问题关联候选时提示离页会释放当前报告，可先下载或在新标签打开目标。CMS/仓库编辑完成后的复查是显式动作；返回详情只读取当前事实，不重新发布、不启动检查。

### 文字线框与呈现职责

```text
SEO / 页面目录                       [列表 | 路径树]
目录依据与时间 · 完整/不完整 · 失败来源 → 诊断
[搜索标题/路径/来源标识] [内容语言] [来源] [更多筛选]
已应用条件（可逐项移除）       范围：匹配 N / 总数未知
选择 | 页面/候选 · 内容语言 | 来源 | 发布 | 索引 | sitemap | 问题
     | /docs/example       | MDX  | 已发布 | 允许 | 排除及原因 | 2
     | 未映射：内容标题     | CMS  | 已发布 | 原因 | 排除       | 1
分页 / 每页条数                    [检查已选目标（数量）]

SEO / 页面详情                       [来源定位] [检查此页面]
标题 · 实际语言 · 来源定位 · 公开路径或“尚无公开路径”
规则预期             实际 XML          响应检查        官方收录
包含/排除 + 原因      观察/未观察/未知    结果 + 时间      未接入
--- 四列在窄屏变成相邻的带标题分区，不合并状态 ---
关键问题与下一步（默认展开）
Metadata / canonical / 真实 alternates / 社交信息 / 结构化类型
来源及编辑边界 / CMS 提交与效果（有记录时） / 观测证据
```

详情的预期/实际不能拆成必须反复切换的互斥页签。核心 `SeoResolution` 已给 title/description/social/canonical/languages，直接呈现；完整 Twitter/JSON-LD 实际类型等尚未由目录提供的字段，仅在 checks 实际提取后展示，未检查时写“尚未验证”，不为补一张详情卡加载全文或在 UI 重写 metadata 映射。长字段和安全证据可折叠，异常摘要始终可见。JSON-LD/HTML/XML 以转义文本显示，不执行脚本、不把外部响应注入 DOM。无来源字段时明确缺项，不用占位示例冒充数据。

## 4. 列表、树、查询与规模

列表支持跨路径查找、比较、过滤及批量选定检查。路径树只表达 URL 路径的包含关系：虚拟目录不是页面，不可显示“可索引”；叶节点关联真实候选，同路径多来源以冲突组呈现。未映射候选放“尚无公开路径”集合，受保护路由只列策略类别，不枚举用户/team 私有实例。Docs 阅读导航另提供“查看所属导航”链接，不能作为这棵管理树的数据结构。

树按父路径按需加载直接子节点，分页/“更多”作用于当前父节点，不一次渲染全站树。节点直接消费 `AdminPathChildrenResult` 的 direct/descendant/self/unassigned/totalGroups 口径；实际父路径本身的候选单独可进入，不重复算入孩子。无路径入口跳列表 `reasonCode=route.unmapped`，不制造 `/unmapped` 页面。节点只显示本次目录依据可确定的后代数量；不完整时显示已知数和未知范围。搜索后转为列表结果并保留路径面包屑；“在路径树中定位”按祖先逐级打开，禁止假称搜索已扫描整个未加载客户端树。虚拟父节点由完整 URL 分段投影，不按标题或 Docs 分组名推断。

### 查询输入与排列

| 输入 | 约束与语义 |
| --- | --- |
| `q` | trim，最大 `SEARCH_QUERY_MAX_LENGTH`（现为 100）；按标题、公开路径、可见来源标识匹配；不搜索正文、账号或 secrets。客户端防抖只节流输入，服务器覆盖选定目录范围 |
| 内容语言 | 单选/全部，来自来源支持及核心实际语言状态；允许诊断来源中的未启用语言，明确标“未提供服务”；与 UI locale 分开 |
| 来源/集合 | `sourceId` 与实际注册集合白名单，选择器按来源种类分组；全部为缺省，不接受任意 SQL 字段/目录路径；来源已关闭作为能力诊断，不能为查看旧数据绕过关闭门禁 |
| 发布、索引、sitemap、核心原因/问题 | 来自 `InventoryQuery` 枚举/原因及诊断码，各维单选、跨维 AND；目录只筛核心 `SeoResolution` 问题，不把 noindex 翻译成未发布。HTTP 问题在当前 checks 报告按严重度/规则筛选，不能事后过滤目录本页却声称全范围 |
| 路径前缀/树父路径 | 只接受核心规范化的本站 pathname，不接 origin/协议/`..`；上限复用核心路径字段。根目录与未映射集合分开 |
| 排序 | 首版固定使用核心顺序：pathname（未映射最后）、URL locale、sourceId、recordId、contentLocale；不另加更新时间/问题严重度排序。明示排序规则，不按本地化标签排序 |
| 页码/大小 | URL 页码从 1 起，复用 `getValidPageNumber` 与 admin 字段；pageSize 来自 `ADMIN_TABLE_PAGE_SIZE_OPTIONS` 且不超过 `MAX_ADMIN_TABLE_PAGE_SIZE`，不新写 500 常量。查询服务再验证 safe integer 与提供方实际结果范围 |
| 目录依据 | 每次查询返回 `AdminInventoryResult.basis`；无后台持久游标/跨请求事务快照。客户端比较配置、内容发布和来源 revision，变化时提示并回第一页；修订未知时注明实时读取可能变化。上一页与下一页不拼成同一历史快照 |
| 选择/返回 | UI 按 `CandidateRef` 选择，HTTP 动作映射为已校验的 `PageKey[]`，上限复用 checks 目标上限；只选已加载且可检查的行，跨页选择不扩展为“全部匹配”。筛选/目录换代清空并提示；返回只接受本地 SEO 路由白名单及有界已知参数 |

筛选变化回到第一页；list/tree 切换保留共同条件。offset 计算后再次验证 safe integer。已知总量时页码大于最后一页返回有效范围和调整提示，不把“无该页”写成站点空集；总量未知且已到观察末端时写“已加载已知结果”，不显示确定的最后一页。参数重复、超长或未知枚举给字段错误，不能悄悄截断到另一个目标。候选引用采用提供方字段校验器；禁止用一个无限长 JSON query 承载全部目录。报告筛选的字符串同样采用 checks 的 rule/level 字段界限；返回参数只序列化固定筛选字段，上限复用核心 pathname/URL 长度，超出后回目录默认范围并提示上下文未保留。

目录数量、筛选结果、分页和汇总必须基于同一核心目录依据。统计使用明确粒度：候选数、可服务页面/语言数、预期 XML URL 数、观测 XML URL 数和问题数分别命名；冲突的两个候选不等于两个可服务 URL，多个问题不等于多个问题页面。未知总数不补 0；只拿到部分来源时标“已知 N”，禁止从当前页条数算覆盖率。

普通打开只读取轻量目录/规则，不请求页面 HTML/图片或遍历所有站内链接。核心负责本次目录收集上限、来源分页和完整性；不同列表请求允许重新形成核心实时目录，本域不增加长期管理快照。组合层不能在同一请求为总数、列表、树重复 list 来源，也不把 source 页面先分页后用客户端 SEO 条件过滤。请求内复用一次授权读取和同一目录视图；来源失败保持部分结果和失败来源，不能失败后按另一宽松策略重列 store。

大站达到核心收集上限时明确返回“范围未完整收集/超限”，保留已知记录和来源诊断；缩小条件只改变显示范围，不承诺当前版本会自动获得超出收集预算的数据。不增加无上限扫描兜底。树节点在过滤后的同次目录上、分页前聚合；核心 `readAdminPathChildren` 承接，禁止用列表本页造整棵树。后台不建 SEO 页面表、自有永久快照或缓存 TTL。

## 5. 查询门面与动作草案

本节仅拥有后台查询投影及组合操作。直接引用核心 `CandidateRef / PageKey / AdminInventoryRow / AdminInventoryResult / InventoryQuery / AdminSourceLocator`、检查域 `SeoCheckInput / SeoCheckReport / SeoSitemapObservation`、CMS `CmsMutationResult`；不重定义其字段。实施后迁到原生声明并由本文链接，不维持双份合同。

~~~ts
interface AdminSeoPageQuery {
  page: number;
  pageSize: number;
  filters: Omit<InventoryQuery, "offset" | "limit">;
}

interface AdminSeoPageDetail {
  readAt: string;
  row: AdminInventoryRow;
  sourceActions: readonly AdminSeoSourceAction[];
}

interface AdminSeoCheckSelection {
  pages: readonly PageKey[];
}

interface AdminSeoSourceAction {
  kind: "open_cms_entry" | "open_cms_navigation" | "locate_file"
    | "locate_code" | "open_config_guide" | "open_public_url";
  target: { state: "available"; href: string }
    | { state: "locate"; locator: AdminSourceLocator }
    | { state: "unavailable"; reasonKey: string };
}

function listAdminSeoPages(input: { query: AdminSeoPageQuery }): Promise<AdminInventoryResult>;
function getAdminSeoPage(input: { candidate: CandidateRef }): Promise<AdminSeoPageDetail | null>;
function checkAdminSeoPages(input: { selection: AdminSeoCheckSelection }): Promise<SeoCheckReport>;
function checkAdminSeoSitemap(): Promise<SeoSitemapObservation>;
~~~

`AdminSeoSourceAction` 是本域呈现联合，不包含业务 mutation；href/定位字段复用核心 pathname/URL 上限和固定 catalog key 白名单。`listAdminSeoPages` 计算合法 offset 后调用核心 `readAdminInventory`，返回其结果而非复制 DTO；概览只取其 `basis/total/filteredTotal/summary`，语义是候选决策计数。路径子节点直接消费核心 `readAdminPathChildren` 的聚合窗口，不重复定义节点合同。详情直接调用 `readAdminPage`；成功时返回 `readAt/row/sourceActions`，null 表示提供方已成功读取来源并确认候选不存在，界面写“当前来源未找到此对象”，不猜删除/迁移原因。来源失败/能力关闭按提供方有类型错误单列反馈，不吞成 null；无全站依据的详情不伪造目录完整性。

需要同请求组合目录、树、规则时，在服务端仅调用核心 `readAdminDirectoryBasis(): Promise<AdminDirectoryBasis>` 一次，将其真实 directory/context/rows 传给核心 `selectAdminInventory/selectAdminPathChildren` 与检查输入准备；候选语言分布只对该依据做只读计数，未知范围不算百分比。`AdminDirectoryBasis` 永不成为 Action 返回值或客户端 DTO。纯 RSC 请求复用核心的请求 cache；非 React action 显式传既有 basis。

`checkAdminSeoPages` 和 `checkAdminSeoSitemap` 是 `actionClient` 的薄入口，授权后调用 checks 拥有的服务器组合 `prepareAdminSeoCheckInput({selection?, basis?: AdminDirectoryBasis}): Promise<SeoCheckInput>`，由它读取核心授权目录依据一次并复用 directory/context/rows，再调用 `checkSeoResponses/observeSeoSitemap`。`selection.pages` 直接对应 checks 的选择字段。不接受客户端上传 basis、`SeoCheckInput`、transport、limits、signal 或 URL；source/body/语言组读取都由提供方承担。规则页调用 `evaluateSeoRules`；同请求若还需目录投影，组合复用同一目录依据，不从当前 10 行创建完整 `DirectorySnapshot`，也不二次读全目录。

检查 manifest 大于 10,000 候选时使用明确 `scope=selection`，保留已知总数/省略项；8 页 HTTP 仍可比较所选目标，整站 XML 集合一致性必须标未验证。这个选择/覆盖属于 checks 合同，不降低核心 50,000 候选预算，也不把局部投影当完整目录。

当前会话报告的过滤只作用于那份报告，输入为已知 `reportId + level/ruleId + 明细页码`，在客户端对有界 `issues` 排列；报告若 `coverage.truncated` 或问题明细截断，保留全量计数与省略提示。没有 `getCheck(runId)`、跨会话查询或服务端问题历史；重新打开问题页只做纯规则读取，主动 HTTP 必须再点击。

`sourceActions` 只有 `open_cms_entry / open_cms_navigation / locate_file / locate_code / open_config_guide / open_public_url` 这类后台呈现动作；每个动作含可用性/不可用原因和提供方定位，不含可执行源码、任意 URL 代理或 SEO 写入能力。官方数据的“未接入”是当前集成能力说明，不伪造 Search Console DTO。

### 权限与 I/O 顺序

1. 页面/RSC 入口先 `requireAdminOrRedirectHome`；Server Action 先 `requireAdmin`。服务端门面必须验证管理员上下文，不能仅信任客户端角色或可构造的 `isAdmin` boolean。
2. 用共享 Valibot schema 校验目标、枚举、数组和最大长度；查询参数解析不访问来源。action 使用 `actionClient.inputSchema`，所有真实 I/O 在 action 内再次授权后开始。
3. 先按构建拓扑与部署CMS能力决定读取分支，不增加每请求中央开关D1读取。纯MDX/代码内容查询不为CMS gate读D1；既有管理员会话鉴权另计。CMS关闭时不触碰CMS内容来补标签、总数或跳转。
4. 列表/树获取一个核心管理目录依据，详情按候选读取；依赖候选身份的请求在定位后执行。纯规则与 HTTP 检查共享已准备的输入，不额外 list 来源。CMS 提交效果没有通用历史读取合同，首版只消费调用方实际持有的 `CmsMutationResult`；直达详情显示未记录，不扫描日志或假设存在 getPublication API。
5. 基于同一目录事实投影/排列/统计，再返回最小 DTO。私有来源路径、草稿标题仅在受权管理响应中出现，不进入 sitemap、公共缓存、日志或公开接口。

只读来源查询可用 React `cache` 做本请求复用；检查动作不能被不变缓存冻结。管理页面/RSC/下载遵守既有受保护页不公开缓存的约束，不新增 edge cache 头或把管理数据写入公共目录 key。此设计不增加 public/admin REST/MCP 操作；后续若需要，必须走独立 adminOperation/权限/文档，不直接暴露本门面。

## 6. 来源定位、修改与发布反馈

| 来源/情况 | 主要入口 | 修改边界与返回 |
| --- | --- | --- |
| CMS 可用且 entry 存在 | 提供方返回的 entry ID → 既有编辑页；未映射 Docs 另有对应导航入口 | 由 CMS 校验并写入；详情保留“返回 SEO 对象”链接。只复用已支持的安全返回参数，若 CMS 不支持则在原页保留 SEO 页/浏览器返回，不塞未消费参数 |
| MDX | 显示相对仓库路径、内容语言、frontmatter 相关字段；可复制定位 | 代码/仓库修改并重建部署；仅在已配置可信仓库 origin 时生成文件链接，不猜分支/仓库 URL，不提供浏览器写表单 |
| 代码页面 | 路由声明与 metadata/canonical 所属文件 | 回代码修改；未声明路由诊断不自动登记为可索引页面 |
| 部署能力/来源拓扑 | `/admin/config` 部署诊断、部署配置说明 | 不在 SEO 保存来源覆盖；显示生效所需重建/部署 |
| CMS 部署开关 | 配置工作台的部署诊断与说明 | 显示构建有效值及修改位置，说明重建/部署生效；运行热切仅作为未来独立需求，不展示未实现开关 |
| CMS 关闭/来源丢失 | 能力诊断或源配置说明 | 不显示可用编辑按钮，不绕过 CMS action 门禁；旧候选深链说明来源不可用，来源数据仍由原系统保留 |

提供方的源文件定位只读、相对受配置内容根目录；不接受用户传入绝对路径后读取磁盘。公开 URL 打开只在核心确认页面可公开服务时提供；草稿/私有/未映射候选不伪造公开预览链接。源码、用户标题与记录内容不翻译；操作文案和原因解释走管理 catalogs。

调用方持有 CMS `CmsMutationResult` 时，可展示其 `commit` 与各 `effects`，不能只画一个“发布成功”。提交已确认、搜索失败、缓存未配置、等待第二次清理、检查尚未运行分别呈现；普通 SEO 直达没有该回执就显示未记录。重做 CMS 后处理应跳原 CMS 恢复入口，由 CMS `reconcile` 执行；SEO 本轮只提供检查操作，避免把重新发布当恢复按钮。

## 7. Sitemap 与检查操作

Sitemap 页顶部始终标出预期依据，主动操作返回后另列 XML 观测时间。三种视图为预期、本页最近一次观测、差异；差异分为应有但未观察到、观察到但不应有、条目字段不一致、无法比较。只有 XML 与目录的相关范围完整且基线可比较时才能给确定差异；来源不完整、配置换代、XML 解析失败都显示无法比较与原因。后台 XML 明细受 checks 上限约束，优先选定页面；只显示 200 条不代表全站只有 200 条，未保留某 URL 不等于它不在 XML。

本页最近一次观测是历史事实，不冒充当前源站；刷新/离页后没有最近观测，显示“本页尚未取得实际 XML”。普通打开不抓取 XML；“检查实际 sitemap”调用 `observeSeoSitemap`。公开 XML 链接/下载是显式用户动作，首版直接打开公开 `/sitemap.xml`，另可下载现有报告 JSON；不增加管理代理。不能把截断 entries 拼回原始 XML，不能用实时目录计算生成的 XML 冒充线上文件。实际返回重定向时保留跳转链和最终 URL；不悄悄改成最终地址再宣告起始 `/sitemap.xml` 正常。

预期条目来自核心公开目录/`buildSitemapArtifact` 既有接线，不把管理 snapshot 传给公开产物构建器；Sitemap 路由一次读取其需要的公开轻量事实，不再并列读取另一份全站管理目录。无法获得完整公开依据时，预期区展示不可生成与来源诊断，不伪造可下载预期 XML。规则与观测比较的输入供给由 core/checks 组合契约承接。

检查入口只有：单个可服务页面、明确选择的目标、实际 sitemap、已存在报告的重新检查。规则解释读取不需要创建 HTTP 运行；未映射/私有候选仅可做提供方支持的规则检查。首版不提供“扫描全站/检查全部匹配”，不接收任意 URL 输入。目标数量、并发、重定向范围、超时、响应大小、频率限制和证据保留统一复用 checks 契约；后台不定义第二套上限。

点击检查前显示范围、数量、所用目录依据。首版同步执行：按钮 pending 表示当前页在等待响应，没有“任务已受理”票据或队列进度；结果在原页展开并可下载，toast 仅补充。返回 `execution=completed` 只表示选中范围执行完成，仍可含 error/fatal；partial/failed 保留已取得证据及未验证数。本域直接引用 checks 的后台最多 8 页、32 请求、HTTP 执行 8 秒 preset，不复制为私有常量；目录输入准备另受核心读取预算和请求时限约束，界面不承诺整个 action 在 8 秒内完成。未提供 Server Action AbortSignal 接线时不显示取消按钮；切页只释放 UI，不能声称远端已取消。

丢失响应、进程失败或刷新时显示“未取得本次结果”，不存在查原操作接口，不自动重发。再次点击会做一次新的有界只读检查并产生新 `reportId`；不会重复发布/清缓存。报告只放当前页面客户端内存，不写 localStorage/sessionStorage/服务端记录；离开前可显式下载。新检查期间保留旧报告并标出旧依据，完成后替换当前报告；旧报告只在此前下载的文件中保留，不承诺历史。旧响应晚到时按 UI 本地请求代次丢弃，不能覆盖较新选择。

checks的 `displayUntil`（首版15分钟）仅表示展示新近性，非服务端记录TTL。当前界面不重复读来源以证明报告仍最新；期限内也明确“当前来源版本尚未重查”，期限后显示陈旧。目录/目标变化会释放当前检查会话；具备独立新basis时复用checks的 `compareSeoCheckBasis`，不由UI自写修订比较。用户可下载或重查；没有“运行记录已到期”或可恢复reportId URL。官方收录始终单独显示未接入。

## 8. 可见状态与恢复

| 状态 | 呈现与下一步 |
| --- | --- |
| 初次加载/局部刷新 | 当前目录范围保持可见，加载区用 Skeleton；筛选区不被整页替换；局部错误只影响该区 |
| 确认空目录 | 仅在来源完整且零候选时说“当前来源没有页面候选”；指向页面声明/内容配置说明 |
| 筛选零结果 | 展示已应用条件和清除入口；保留站点/来源真实状态 |
| 来源查询失败 | 失败来源、读取时间、稳定错误码、是否有可用旧依据；其他来源继续可读；重试目录读取不触发发布或全站检查 |
| 目录/检查陈旧 | 分别列出当前依据与本页报告时间；核心首版来源失败不服务旧完整目录，后台不得增设旧目录降级；检查新近性遵守 displayUntil |
| 来源关闭或配置错误 | 显示部署能力状态及修改位置，不等同“CMS中没有内容”；明确关闭/未选择与非法来源拓扑、读取失败的差别，无runtime切换UI |
| 尚未检查/等待检查 | 显示本地规则结果与“本页未检查”或“等待响应”；不写“后台执行中/同步中”猜测传播 |
| 部分检查/抓取失败 | 通过、失败、未检查各有数量；目标级原因可达，整体不能显示全通过 |
| XML 未取得/观测陈旧 | 显示未知；不把缓存旧副本、未保留明细或无本页结果折算成未包含 |
| 对象移址/删除/权限失去 | 保留所请求身份与原因，给目录/来源入口；权限失去后不继续显示草稿缓存 |
| 未接入官方收录 | 明确“未接入官方数据”，提供工具说明；不给“未收录”徽章 |

## 9. 代表场景走读与可观察验收

以下是对共享 S1–S9 的设计走读，尚非浏览器执行/用户验收。

| 共享场景及输入 | 管理员路径与结果 | 后续实现应留的证据 |
| --- | --- | --- |
| S2：CMS 条目已发布，Docs 未映射 | 概览 → 已发布且 sitemap 排除 → 无路径候选详情；解释核心未映射原因，显示 CMS 内容/导航定位；操作回 CMS 完成，返回后显式重读目录 | 无路径也有稳定深链；没有“加入 sitemap”绕过规则；来源与原因可核对 |
| S2/S8：合法发布但页面/集合主动排除 | 列表可同时显示“已发布、可索引、sitemap 排除”；详情显示所属策略及修改位置 | 独立索引/包含状态与共享规则完全一致 |
| S4/S5：CMS 已关闭，MDX 仍启用 | SEO 导航保留，概览区分禁用与失败；MDX/代码候选可读，旧 CMS 详情指向能力说明，编辑入口不可用 | 页面、搜索筛选、总数、来源定位均不读取 CMS；没有把旧缓存标题带回 |
| S1/S4：MDX 页面实际 HTML 缺 metadata | 当前报告 → `html.*` 字段缺失 → MDX 候选详情，对照来源字段/核心预期与实际 HTML；定位 frontmatter 或输出映射。若是 frontmatter 必填描述本身缺失，内容构建应拒绝新发布，后台只解释当前已部署版本，不声称可读取工作区构建失败文件 | 有效来源、最终 fallback、HTTP 缺项与构建失败分清；缺项修文件/映射后部署再检查，无数据库“保存 SEO” |
| S7：一个来源查询失败 | 页眉不完整提示；其余候选已知数可查，sitemap 比较不下确定结论；读取重试成功后换新依据 | 错误不变成空集，旧依据与新依据不拼页；XML 生成政策归核心 |
| S6/S8：本页 XML 观测陈旧且包含旧 URL，检查返回 301 | Sitemap 本页观测 → 时间/配置差异 → 旧 URL 与跳转链；当前规则只解释新 canonical；就地查看报告后进入候选详情 | 本页旧观测仍标历史；不是自动改写/删除来源；重定向链和起始响应可读 |
| S8：发起页面检查，部分失败再重查 | 详情选当前对象 → 显示范围 → 等待同步响应 → 查看失败目标 → 显式新检查；需要旧结果先下载 | reportId/部分结果/重查基线及拒绝原因可追踪；GET 不执行；无受理票据 |
| S8：提交回复丢失、离开再回来或展示期限到达 | 失联显示未取得，返回页面不恢复报告；仍留页的报告过 displayUntil 标陈旧；显式选择当前范围再查 | 关闭组件不伪造取消；不提供查原运行；不凭 toast 判成功；无 server TTL 承诺 |
| S8/S9：普通 HTTP 检查通过，未接入官方平台 | 详情仍显示官方数据未接入；预览部署的规则预期按核心禁止索引 | 不用 HTTP 200/包含于 XML 推导官方已收录或生产可索引 |

设计验收还需覆盖：冲突同 URL 两来源可分别定位、长多语言标题、非默认内容语言和关闭 i18n、500 行上限/未知总数/深树按需加载、空结果与失败的不同反馈、Back/直接深链保持上下文、非管理员无法取得任何管理 DTO。

## 10. 工程结构、设计系统与未来实施单元

当前 SEO 管理界面作为 [discoveryAdminFeature](../../packages/saas-admin/src/composition/features.ts) 加入完整 Admin SPA。宿主只负责实时管理员准入；浏览器通过生成的 cookie HTTP 契约读取原生管理组合，不创建第二份 SEO 业务模型。

| 工程入口 | 职责 |
| --- | --- |
| [SEO screens](../../packages/saas-admin/src/features/seo/README.md) | 概览、页面目录、详情、sitemap 与有界检查的呈现和交互 |
| [Admin composition](../../packages/saas-admin/src/composition/features.ts) | 一次声明功能贡献，派生现有 URL 与导航 |
| [管理查询组合](../../packages/saas-server/src/composition/seo/README.md) | 原生目录、依据与规则报告，保留完整基础集合与有界显示窗口 |
| [Console read contract](../../packages/saas-server/src/contracts/browser/admin-console-reads.ts) | 管理端读取的有界输入、DTO 与独立准入 |

依赖方向为 Screen → 生成的 HTTP client → 原生管理组合 → core/content/CMS/checks 契约。精确签名以原生声明为准，页面私有表格和筛选留在所属 screen；跨 screen 复用后才提升到 SEO 的 `_components`。

URL 筛选与分页使用现有 nuqs adapter，路由和异步读取由同一个 Admin data router 与查询寿命管理。局部加载、失败与重试保留明确反馈；管理员准入在宿主和每次 HTTP 调用分别检查。状态与草稿不依赖 RSC 页面重新创建。完整工作区约定见 [Admin 客户端](../admin-console/client-workspace.md)。

文案留在所选应用每个配置 locale 的 `Client.Admin.Seo`、`Client.Admin.Shell` 和必要 `Client.Validation`。Admin 根提供 [实际选择的命名空间](../../apps/starter/config/i18n/client-scopes.ts)，新增读取由原生调用图检查供给；机器原因/规则码不翻译。启用 locale 与描述符驱动选项，不写死模板语言、品牌或域名。

[AdminApp](../../packages/saas-admin/src/app.tsx) 统一组合 Ant Design、URL locale、theme 与路由生命周期。SEO 功能不重复包裹 provider；公开 Blog/Docs 仍属于框架内容页面。列表使用 ProTable、Tree、Form、分页和 Descriptions，报告保留文字状态与主题，不创建评分仪表盘或关系图编辑器。

桌面列表保留路径/语言/原因优先列，其他信息在详情；移动端同一数据采用紧凑条目并可进入完整详情，树按一级路径逐层浏览。筛选收进有标题 Sheet，已选条件摘要常驻；不把关键错误藏入 hover。表格有 caption/列头，路径层级使用可展开列表与 `aria-expanded`；只有完整键盘规则实现后才使用 ARIA tree。加载/执行反馈用适度 live region，焦点从详情返回原行或失效目标提示；检查前后均可键盘操作。200% 文字缩放、窄屏、长 canonical/标题、深树与对照区须实际验收。

| 后续开发单元（均待实施授权） | 前置与拥有范围 | 共享贡献、可观察验收、模型更新 |
| --- | --- | --- |
| A1：目录调查完整切片 | core 稳定候选/目录查询 + content 定位；实现 SEO 列表/详情及受权组合门面 | 导航增加独立 SEO；所有 locale catalogs 增 `Client.Admin.Seo`/Shell 标签与 validation keys；S2 能找到无路径候选→解释→所属来源→返回；更新本设计实际入口与共享模型 §7 |
| A2：路径定位与规模 | A1 目录依据/过滤；实现路径子节点、列表/树切换与分页恢复 | 不动 Docs 导航 schema；冲突/深树/未知数量/换代有证据；本设计 §4 更新原生查询合同链接 |
| A3：预期/实际 XML 对照 | core 预期产物 + checks XML 同步观测 | 概览/Sitemap 只读组合；本页陈旧/失败/重定向路径可走通，普通打开无 HTTP 扫描；共享模型 S7/S8 更新实际支持 |
| C1：按需检查闭环 | core/checks 同次有界输入 + 同步执行合同；实现薄 action、原页报告/问题分页与下载 | checks/schema 上限只引用；丢响应/部分失败/displayUntil/刷新释放明确；所有操作授权覆盖；更新本设计 §7/检查原生声明与共享 S8 |
| B/C2：能力与发布联动 | CMS gate/发布效果定位、内容 MDX；只扩展现有查询组合和来源跳转 | CMS 关闭仍可用、源跳转准确、提交/效果/观测分开；与 CMS 作者顺序改同一 sidebar/catalog；共享 S3–S5 更新 |

共享文件（sidebar、catalogs、schema bounded-string 测试）实施前交精确贡献，由总控安排短期写入顺序；不复制共享导航、不建立永久审批角色。后台不修改 scheduler/Worker/config 定义/数据库迁移；这些改动由对应域承担，后台提供消费与验收要求。

2026-11-01已授权实施，由 `seoadmin-bonu` 主控、`seodir-tariza` 实现目录切片。原生来源/SEO/检查类型已接入；[查询门面](../../packages/saas-server/src/modules/seo/pages/index.ts)、[URL schema](../../packages/saas-server/src/modules/seo/schemas/admin-seo-query.schema.ts)、[检查action](<../../apps/starter/generated/actions/content.ts>)、[报告](<../../packages/saas-admin/src/features/seo/_components/seo-check-report.tsx>)与真实页面已落。精确字段以原生声明为准，本节草案不作为额外类型副本。检查限流、可信transport和预算由checks服务拥有，薄action仅授权/输入/调用。

代码存在与真实浏览器验收分开。针对性验证、尚存限制及最终接受状态只记当前实施Task；[后台E2E](../../apps/starter/tests/e2e/admin-seo.test.ts)覆盖目录→详情→来源配置位置→显式检查/刷新释放、路径树、XML和无权限，需在总控隔离候选上执行。根lint/typecheck/unit/check:vinext/integration/E2E（含build）与最终audit由总控统一安排，领域作者不重复运行共享构建或占18788。
