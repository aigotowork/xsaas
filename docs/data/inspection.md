# 数据说明与场景查询设计

> [文档地图](../README.md) · [领域入口](README.md)

## 目标与范围

平台管理员在 `/admin/database` 理解表和字段，并选择内置排障场景，填写参数后读取真实状态。
保留现有 Studio 表浏览、编辑与 SQL 能力，提供数据字典和场景查询。当前场景覆盖待投递定时任务、团队成员、通知收件箱、工作区有效余额、权益发放排障和功能开关变更。
系统查询随代码版本保存、评审和发布。本批不引入用户 SQL 存储、数据库 VIEW 或新迁移。

## 当前事实与目标

当前工作台由 Prisma Studio Core 的 SQLite adapter 发现数据库结构，私有 cookie-admin 接口执行 D1 SQL。
结构可以发现，业务描述无法从 SQLite 自动还原。现有 schema 的业务注释不均匀，且时间存在 Unix 秒、毫秒与文本表示。
`scheduled_job` 是等待投递 Queue 的持久任务，并非执行历史；投递成功即删除。

数据字典以实际 Drizzle 表/列为结构来源，邻近 schema 维护有类型校验的业务说明。目前覆盖47张业务表，包含冻结的10张通信表与计费审核表。所有已导出的业务表、字段都有说明；含义、单位、空值、状态与生命周期按源代码确认，不用通用占位说明冒充覆盖。公共时间等共享列复用说明；类型、约束、物理关系从schema提取，额外逻辑关系明确标识没有数据库外键。

## 模块与依赖

```mermaid
flowchart LR
  Schema[Drizzle schema] --> Dictionary[数据字典]
  Metadata[业务描述] --> Dictionary
  Inputs[唯一输入 Schema] --> Catalog[自动发现与参数表单]
  Readers[Repo 原生查询与领域读取] --> Catalog
  Readers --> Scenarios[场景查询服务]
  Catalog --> Page
  Dictionary --> Page[管理员数据库页面]
  Scenarios --> Route[cookie-admin 场景接口]
  Route --> Page
  Page --> Studio[现有 Prisma Studio]
```

原生序列化契约：[contracts.ts](../../packages/saas-server/src/modules/administration/database-inspector/contracts.ts)。数据字典的 `getDatabaseDictionary({ locale })` 由 `apps/starter/db/dictionary/index.ts` 提供。显式 `createDatabaseInspector(dependencies)` 返回 `list` / `describe` / `run` / `explore`：目录、查询图及实际执行使用同一组查询能力。原生依赖与生命周期见 [模块说明](../../packages/saas-server/src/modules/administration/database-inspector/README.md)；应用选择同一请求 session 的 Repo 和原领域只读投影，服务不读取默认 binding 或身份。页面服务端读取字典和目录，客户端仅接收可序列化 DTO。

## 场景与口径

| 场景 | 参数与范围 | 结果语义 |
| --- | --- | --- |
| 待投递定时任务 | 类型、可选时间范围、有界数量 | 仅 D1 待投递数据；不代表 Queue 全量或执行结果 |
| 团队成员 | 必填 teamId、有界数量 | 成员关系、成员用户与可空邀请人；同表角色独立 |
| 通知收件箱 | 必填 userId、可选未读、成对时间/ID 游标、有界数量 | 复用个人收件箱可见性与排序；省略通知正文，仅包含已发布且未过期的收据 |
| 工作区余额 | 必填 workspaceId | 复用账本余额计算，正确处理有效期、冻结和额度上限 |
| 权益发放排障 | 必填 workspaceId、状态、可选时间范围 | 复用履约查询，展示状态和原因；不触发补发或重试 |
| 功能开关变更 | 可选开关名称 | 复用开关审计读取，解释继承默认值的 null 语义 |

描述包含用途、使用时机、参数含义、每行含义和空结果解释。界面显示来源路径；只有实际可编译的查询才展示生成 SQL 和绑定参数。多步骤或领域计算保留真实服务来源，避免展示与执行无关的示例 SQL。

已有读服务/查询构造函数优先复用，必要时由原领域提取共享查询。禁止拷贝计费、调度或开关业务规则形成独立版本。每个入口只读，确认依赖不存在写入、补偿或外部调用副作用。服务端通过白名单查询 ID 选择实现，不接受客户端函数名或 SQL。

调度列表与场景共享 `scheduledJobsQueryOptions` 的筛选、排序和限额，各自选择必要列，原列表默认100条且仍提供payload。时间范围采用 `[from,until)`；秒精度表的上下界均向上取整到整秒以保留真实比较含义。场景展示的SQL来自实际执行的同一个Drizzle查询。

余额仅查询exact工作区自身账户，不汇总资源账户；展示最多100个维度，底层复用完整bucket/grant规则计算。履约列表包括工作区及资源分支，按createdAt毫秒筛选，原生Fulfillment投影补充表中code；原发放reason单独展示，attempts未加载不解释成从未尝试。开关查询沿用全局最新30条窗口后筛key，可能存在更早的匹配；空结果和截断提示都说明此边界。

## 交互与执行边界

同页呈现工作台、数据字典、场景查询三个入口。字典可按表名/说明检索，显示字段说明、存储格式、关系、生命周期和代码来源。查询目录显示场景描述，生成参数输入并执行，结果使用只读表格；空结果和错误有明确说明。保留现有工作台 URL hash 行为。

管理后台自有界面采用已安装的Ant Design/ProComponents，复用共享admin/layout中单次 `AdminConsoleProvider` 的locale、dark theme、SSR样式和React19适配；数据库页用现有 `NuqsAdapter` 承载标签、搜索和场景选择的URL状态。Tabs/Table/Descriptions/Form等承担标准交互；范围限此管理模块。Studio内部界面仍由第三方原包提供。参数业务校验继续由共享Zod schema和服务端承担，不为UI迁移复制规则。

数字参数使用带 schema 最小/最大值的 Ant Design `InputNumber`，沿用默认失焦归一化：输入小于最小值的数字后离开控件，显示值和提交值都会收敛到最小值。浏览器检查须同时核对失焦后的字段与实际请求 body；直接提交非法 limit 仍由服务拒绝。相同起止时间不会被日期控件归一化，服务拒绝后由表单展示错误。探索器参数按钮的可访问名包含参数数量；展开和关闭参数层应保留草稿并恢复焦点。

普通 JSON 查询接口由私有浏览器契约 [`database-inspector.ts`](../../packages/saas-server/src/contracts/browser/database-inspector.ts) 声明，通过共享原生 HTTP 管线暴露 `POST /api/browser/database/scenarios` 和 `POST /api/browser/database/explore`；每次验证 cookie session、实时平台 admin、必需的同源 Origin、JSON 内容和 8192 字节请求体上限，拒绝 Authorization 请求头，响应 no-store。客户端显式传入有界 locale；Studio 的 localized `/admin/database/query` 协议保持独立。服务端按查询参数 schema 验证并绑定，结果有界且提供截断提示。面向用户的新增文案覆盖 en/es/zh；标识符、SQL 和源码路径不翻译。

## 验收与当前支持

现有Studio、47张业务表字典、四类场景服务和Ant Design界面已完成首版交付。生产构建成功，D1聚焦28项通过；浏览器验证原SQL、三语字典/真实查询及权限（标准末轮5/6，中文超时项定向复核通过）。固定18789预览实际完成四场景表单、1440桌面与390窄屏、暗色刷新和浅色恢复检查。完整证据与整仓lint/fallow尚存的并行/既有发现见 [集成任务](../../.controller/database-inspection/tasks/integration.md)，不声称所有并行模块均已验收。
验收：真实 schema 覆盖所有业务表/列，描述与源代码规则一致；真实 D1 查询验证参数、时间单位、结果及无写入；匿名、member、跨源和非法参数被拒绝；生产构建下浏览器完成查说明、选择场景、填写参数、执行和解释结果，同时原 Studio 可用。局部检查由领域执行，全量 lint/typecheck/unit/Vinext/integration/E2E/fallow 由主控协调。

## 扩展与维护责任

新增业务表/列时，领域作者同时补齐邻近字典说明。覆盖检查以真实Drizzle导出和字段为基准，新增未描述字段或删除后遗留描述应被检查发现；业务描述的正确性仍需按实际读写语义审阅，类型校验无法替代。

新增运维场景时，先识别既有只读服务或共享查询，明确数据范围、每行含义和空结果边界。参数规则和表单提示共用唯一 schema；领域规则保留在原模块，后台只组合已声明的读取能力。

### Repo 查询发现与唯一事实源

| 事实 | 唯一拥有者 | 自动派生内容 |
| --- | --- | --- |
| 参数及边界 | `packages/saas-server/src/modules/diagnostics/schemas/query-inputs/*.ts` 的 `databaseQueryInputs` | 有效 ID、服务端校验、字段顺序、必填、枚举、文本长度及数字/时间控件 |
| 可检查的原生读取 | `src/repo/<domain>/inspection.ts` 的 `databaseQueries` | 查询目录能力和文件来源，无需中央逐条绑定 |
| 表出现、连接、投影、筛选与排序 | 实际 Drizzle Select | 查询图、字段来源、实际 SQL；与数据字典共享物理外键关系 ID |
| 完整行身份 | Drizzle 主键与实际投影 | 实体记录去重、复合键及真实结果连线 |
| 场景/字段解释 | en/es/zh catalog | 目录及结果列文案；业务含义仍由作者维护 |

输入侧的构建期 glob 仅收集浏览器安全 schema；Repo 侧独立收集 server-only 声明。目录构建要求每项输入恰好有一个能力，缺失、重复或多余声明会失败。Repo 元数据用无连接 QueryBuilder 构造，不获取 D1；通过校验的实际读取及其 EQP 共用一个延迟创建的会话。新增领域只需提供上述约定导出及文案，无需增加 ID 列表、解析 switch、后台参数绑定或平行查询图。

`defineStoredDatabaseQuery` 由 [原生查询模块](../../packages/saas-server/src/runtime/storage/README.md) 提供。通知的 [inbox-query.ts](../../packages/saas-server/src/modules/notifications/repository/inbox-query.ts) 同时服务领域收件箱和检查读取；检查声明只选择可展示列，不复制可见性、未读、游标和排序规则。输入层沿用领域分页上限。`preview` 仅提供无记录读取的初始拓扑；运行后图的筛选/排序来自带实际条件的同一条查询。

当前适配固定 Drizzle 版本的原生 `_.config`、SQL 节点及保留别名之前物理表名的元数据。支持普通表/别名、inner/left 等值连接和显式列投影；OR 连接、子查询、原始 SQL 条件、聚合及无法证明的表达式标记 partial，不把猜测展示成完整血缘。未投影完整主键的结果不冒充可识别实体；left join 的空记录不生成节点。升级 Drizzle 时运行原生图与真实 D1 定向测试确认兼容性。

余额、履约和开关场景继续调用原拥有者，投影同时产生结果及列目录；其多步骤或计算结果保持 partial，未观测指标保持 unavailable。自动发现的对象是明确声明的只读检查查询，并非所有 Repo 方法；不会自动开放写操作、任意 SQL 或敏感列。本轮没有新增依赖、迁移或另一套 SQL DSL。实际检查范围见 [实施记录](../../.controller/database-inspection/tasks/repo-query-discovery.md)。

结构说明来自当前代码；数据库中的未迁移历史结构或临时表仍可在Studio查看，但不冒充本版本已描述的业务对象。系统查询及说明经过代码评审和版本发布更新，运维执行不修改查询定义。后续如需要管理员自建SQL、共享收藏或持久化参数，单独确定保存/权限/版本语义后再扩展。

## 关系探索与性能分析

本节记录关系探索及查询性能分析的设计依据。首批实现与数据库模块验收已完成，最终证据、实际截图及全仓未通过项见 [集成验收](../../.controller/database-inspection/tasks/graph-integration.md)；前文验证记录仍只对应原工作台、字典和四类场景。本轮未执行线上查询，不据本地结果宣称生产性能。下文目标模型中超出首批原生契约的能力仍属后续范围。

用户随后授权按契约实施并委派。实施批次见 [Proposal](../../.controller/database-inspection/graph-proposal.md)、[Delivery](../../.controller/database-inspection/graph-delivery.md) 与 [进度](../../.controller/database-inspection/graph-controller.md)。首批精确DTO已落到 `packages/saas-server/src/modules/administration/database-inspector/explorer-contracts.ts`。为保留原场景页面已使用的响应契约，新工作区采用私有 `POST /api/browser/database/explore`；内部复用相同场景读取，`POST /api/browser/database/scenarios` 保持表格响应。这一接入选择替代本节初稿的统一替换响应方案。

### 首批已交付的范围

| 能力 | 当前实现 |
| --- | --- |
| 结构与关系 | 从真实Drizzle表配置、ORM声明和字典提取实体、字段、完整键组及双向基数；保留约束证据、部分唯一和未知最小值 |
| 完整查询链路 | 团队 → 成员关系 → 成员用户 / 可空邀请人；同表不同角色分开，包含inactive成员，实际结果按membership ID排序 |
| 同次性能观测 | 团队成员与待投递定时任务使用实际Drizzle编译SQL、明确列别名和一次D1读取；同次返回行和meta，额外EQP单独记账 |
| 其他场景 | 保留余额、履约和开关变更的权威服务；计算/结果节点不冒充底层实体，未接入的指标明确unavailable |
| 页面 | `inspector=explore`；结构、查询、记录、计划四种模式，七个Block；上下文实体、局部展开、字段详情、语句分析及每场景草稿/布局 |
| 运行身份 | requestId关联响应，runId关联结果/指标；日期快照统一UTC ISO，执行保留领域时间单位；失败后旧成功记录明确标旧run |
| 有界范围 | 共用 `packages/saas-server/src/modules/diagnostics/policy/database-explorer.ts`：100实例节点、200边、100观测语句、500计划节点；业务结果沿用100行上限 |

实际接口以 [explorer-contracts.ts](../../packages/saas-server/src/modules/administration/database-inspector/explorer-contracts.ts)、[请求schema](../../packages/saas-server/src/modules/diagnostics/schemas/database-explorer.schema.ts) 和 [共享参数解析/序列化](../../packages/saas-server/src/modules/diagnostics/schemas/database-scenario.schema.ts) 为准。首批不提供任意ORM语法解析、持久查询历史、服务端补充关联读取、跨运行性能比较、浏览器请求耗时指标或逐算子实测成本。多对多通过中间实体呈现；已有查询来源只登记可证明的投影/连接，不声称覆盖任意筛选和排序血缘。

### 工作区体验改进目标

首轮真实视口观察显示，数据库环境说明与页面介绍把关系画布推到了主要可视区之外：1440×768画布起点约为y=759，390×844移动画布起点约为y=953。仅验证画布自身高度和横向宽度，不能证明工作任务在首屏可见。后续交付必须让用户在进入探索器后无需先滚动页面，即可识别当前场景、执行查询并看见可操作的关系图；查询结果、细节和实体范围仍须从同一工作区局部到达。

| 区域 | 首屏职责 | 空间规则 |
| --- | --- | --- |
| 工作区标题与导航 | 识别关系探索并切回 Studio、字典或场景查询 | 紧凑单行/局部溢出导航；探索器激活时收起冗长的数据库环境描述，保留可达入口 |
| 查询运行条 | 场景、主要参数状态、运行/带计划运行及 pending/旧结果状态 | 主动作与场景始终可用；完整参数可局部展开，不将图挤出工作区 |
| 查询图 | 默认主要工作面，显示选中查询实体、关系角色及可访问图例 | 由视口剩余空间分配；1440×768与390×844首次进入均须在无需页面滚动时露出至少320px画布 |
| 数据与观察范围 | 精确记录、实体清单、字段和执行分析 | 通过同页分栏或局部抽屉/分割区打开；打开后仍看见当前图的足够上下文，关闭后还原工作位置与焦点 |

保持原始 Studio/字典/场景页的环境信息可达，不用折叠来移除。首屏验收要求在1440×768和390×844显示场景入口、运行主动作、可见图面至少320px且无横向溢出；附加1024×768检查，验证三栏到局部披露的阈值转换。移动端须真实操作一次实体、详情与结果入口，并保留当前图和选择。该目标不要求将所有字段、整张结果表和诊断详情同时塞入首屏。

当前交付由 [工作区体验 Proposal](../../.controller/database-inspection/graph-workspace-proposal.md)、[Delivery](../../.controller/database-inspection/graph-workspace-delivery.md) 与对应 Tasks 推进。验证使用浏览器视口和DOM实际矩形计算图面在可视区的交集；仅断言canvas自身CSS高度不构成首屏验收。

#### 工作区结构设计

状态：结构和交互已由 Codex 实现，生产浏览器验收通过，具体证据见本节末尾。下列尺寸仍是按壳层（顶栏约56px）和早期截图推导的布局预算，不替代实测；预算与「画布可见高度≥20rem」冲突时，以后者为准，先压缩状态条、结果坞和参数区。

**命名区域**

| 槽位 | 内容 | 责任 |
| --- | --- | --- |
| identity | 页面标题、工具 Tab、环境芯片（D1 名称、KV 简称），点开显示 Overview、标识符与配置 | 数据库页布局；探索器激活时收起简介和资源卡，环境信息保持可达 |
| run-bar | 场景选择、运行、带计划运行、参数入口、查询说明 | QueryRunnerBlock |
| status-strip | 运行状态、旧结果标记、关键指标 | ExecutionSummaryBlock |
| canvas | 模式切换、自动布局、适配视图、图例、图面 | RelationshipCanvasBlock |
| scope | 实体搜索与范围 | GraphScopeBlock |
| detail | 选中的实体、字段、记录、语句或计划节点 | EntityInspectorBlock |
| results | 记录、分析两个分区 | ResultRecordsBlock、QueryDiagnosticsBlock |
| dock-bar | 窄屏底部实体/详情/结果三个入口；宽屏为结果坞标题条 | DatabaseExplorerLayout |

**三个视口的布局与预算**

| 项目 | 1440×768 | 1024×768 | 390×844 |
| --- | --- | --- | --- |
| 骨架 | scope 15rem、canvas、detail 20rem 三列；结果坞在底部 | canvas 为主；detail 在容器宽度足够时右侧停靠，否则为抽屉；scope 为左侧抽屉；结果坞同宽屏 | 单列；实体、详情、结果均为底部抽屉，入口在 dock-bar |
| 首屏自上而下 | 壳层56、identity 44、run-bar 48、status 32、画布区、结果坞标题40，间距共约32 | 同左 | 壳层56、identity 84（标题行加可横向滚动的 Tab 行）、run-bar 88（两行）、status 32、画布内工具条40、dock-bar 48，间距共约40 |
| 推导的图面高度 | 约516px | 约516px | 约456px（工具条以下） |
| 默认打开 | 仅 canvas；detail 在首次选中后出现；结果坞收起 | 同左 | 仅 canvas；三个抽屉均关闭 |
| 滚动所有者 | 页面不滚动；scope、detail、results 各自内部滚动，表格横向滚动限于结果区 | 同左 | 页面不滚动；抽屉内部滚动；标签栏横向滚动限于自身 |

- 工作区高度取视口剩余高度。网格行为 auto、auto、auto、minmax(20rem,1fr)、auto，所有子项设 min-width:0，页面不出现横向溢出。
- 结果坞展开高度取工作区画布区35%与（画布区高度−20rem）中较小者。若结果小于10rem，改用底部抽屉。画布始终不小于20rem。
- 断点沿用现有1200px。大于等于1200为三列；768到1199为单画布加停靠或抽屉；小于768全部抽屉。detail 停靠要求画布宽度不低于24rem，否则改抽屉。
- 视口高度低于40rem不在验收内。此时画布最小高度仍成立，页面允许滚动。
- 抽屉高度：详情45dvh，实体60dvh，结果65dvh。抽屉打开时不缩小画布；若选中节点被遮住，仅平移使其位于未遮挡区，不改变缩放。

**信息优先级**

- 主要：场景选择、运行、画布及选中节点、运行状态。
- 次要：带计划运行、参数、模式切换、实体范围、详情、结果。
- 第三级：查询说明、图例、自动布局、完整指标、运行 ID、环境标识符。
- 第三级一律用图标加提示，或收进气泡。提示须能通过键盘和触屏打开，且每个控件有可访问名称。
- 删除常驻说明段落：场景描述、「别名显示查询角色」提示、「范围变更不读取记录」提示。它们移入对应图标的气泡。
- 运行 ID 显示为末8位，完整值在 title 和复制入口。语句用 S1、S2。裸 UUID 不作为主文本。
- 参数按数量分配空间。0个不显示参数入口。1到2个且宽度大于等于1200时，在 run-bar 内联。3个及以上，或宽度小于1200时，使用参数气泡；窄屏为不遮挡 run-bar 的顶部气泡层，最大高度内部滚动。参数入口带数量角标，必填缺失或校验失败时带错误标记。
- 运行条目前三个动作的顺序固定为运行、带计划运行、参数。窄屏运行占剩余宽度，带计划运行为图标按钮，参数为图标加角标。

**指标可读性**

status-strip 为单行：状态标签、运行 ID 末8位、读取行数、SQL 耗时、场景耗时，均带单位和完整词。其余指标（语句数、写入行数、SQL 返回行数、读取/返回比、覆盖范围）在指标气泡中。覆盖完整时不显示覆盖标签；不完整时显示「已观测小计」警示标签，并在气泡中说明范围。窄屏 status-strip 收为「状态、读取、SQL 耗时、更多」，点击打开同一指标气泡，气泡内有进入分析的动作。不使用红绿性能评分，保持事实标记，指标粒度语义不变。

**图节点与长名称**

- 节点标题用角色或业务名，物理表名在第二行弱化显示，别名作为独立小标签，不让 AS 别名被截断挤掉表名。
- 字段行排序：查询输出、筛选、连接字段在前，其次主键与外键，其余折叠为「还有 N 个字段」。元数据字段沿用现有隐藏集合。
- 字段名在左、类型或值在右，值最多占55%；单行省略，完整内容在 title 和 detail。
- 字号不低于.875rem，行高沿用1.75rem。适配视图不低于现有可读缩放；图大于视口时聚焦根节点所在区域并允许平移，不缩到不可读。
- 窄屏画布沿垂直方向排布（Dagre TB），初始聚焦根节点。
- 选中：2px 主色轮廓加标题底色和 aria-current。查询相关节点保留起始侧强调边。异常用图标加文字标签，不只靠颜色。

**四种模式需要同时可见的事实与动作**

| 模式 | 同时可见 | 可用动作 | 联动 |
| --- | --- | --- | --- |
| 结构 | 实体、主键与外键、双向基数及证据来源；scope | 调整范围、自动布局、查看实体详情 | 选实体或关系后 detail 显示列与关系证据 |
| 查询 | 查询角色节点、连接、输出字段标记；run-bar 与 status-strip | 运行、带计划运行、参数、定位字段来源 | 字段详情显示来源与筛选/连接/排序依赖；已有结果时提供「在记录中定位」 |
| 记录 | 实体记录节点、身份值、值状态（value、null、not_selected、not_loaded、redacted）、截断数量 | 展开已加载记录、选行、查看字段值 | 选行与图节点互相高亮；detail 显示字段值及来源 |
| 计划 | 语句选择、计划树、扫描/搜索/索引/临时排序标记、别名映射状态 | 选语句、选计划节点、重试带计划运行 | 选计划节点后 detail 显示原文、索引依据与匹配实体；语句级指标标明语句范围 |

连续路径：选场景，运行，在记录分区选行，图高亮对应记录，点字段看来源，切到计划模式或分析分区看索引依据，关闭或返回到原位置。记录行与计划节点均提供「在图中显示」，会切换到对应模式并聚焦节点。detail 保留上一次选择的单步返回。

**窄屏抽屉、焦点与位置保留**

- 点节点只选中并更新 dock-bar 上详情入口的内容（选中名称），不自动打开抽屉，以免遮住图。再点已选节点或点详情入口才打开。宽屏保持选中后在 detail 展示。
- 抽屉保持挂载。打开时焦点移到抽屉标题，Esc、关闭按钮和遮罩均可关闭。关闭后焦点回到触发者；若由节点动作打开，回到该节点。
- 画布保持挂载。抽屉打开与关闭不触发适配视图、缩放或重排。仅模式切换、自动布局或适配按钮才改变视口。
- 选择、草稿、会话、已执行参数、选中行和语句在抽屉开合和模式切换中保留。

**状态反馈与恢复**

| 状态 | 表达 | 恢复 |
| --- | --- | --- |
| pending | 运行按钮显示加载并保持可读；带计划位变为「停止等待」；status-strip 显示进行中与上次结果保留；画布顶部2px不遮挡进度线；aria-live 播报 | 停止等待；迟到响应继续按 requestId 丢弃 |
| 旧结果 | status-strip 的「旧结果」标签加图标；记录区只在顶部提示一次；图与选择保持 | 修改草稿后运行，或回到已执行参数 |
| 空结果 | 非错误；显示0行和场景给出的空结果边界说明；查询图保留 | 记录区提供「修改参数」，打开参数气泡并聚焦首字段 |
| 运行失败 | status-strip 内联错误标签与简短信息；上次成功结果保留并标为旧 run | 重试；失败不清空草稿 |
| 参数无效 | 参数入口错误标记；提交失败时自动打开气泡并聚焦首个无效字段 | 修正后运行 |
| 计划未请求 | 计划模式画布内空态，主动作为「带计划运行」 | 点击运行 |
| 计划失败或覆盖缺失 | 逐语句状态标签：已采集、失败、部分、截断、未映射；失败原因在 detail；指标仍可用，运行状态不变为失败 | 重试带计划运行；未映射不高亮错误实体 |

**样式方向**

沿用 Ant Design 与现有 `--explorer-*` 局部变量，颜色只用 `--border`、`--card`、`--foreground`、`--muted-foreground`、`--primary`、`--accent`，状态色使用 Ant 语义标签。新增布局尺寸一律写成局部变量，例如 identity、run-bar、status-strip、dock-bar 高度，scope 与 detail 宽度，抽屉高度，触控最小尺寸（建议2.75rem，仅粗指针）。不加内联样式和魔法数字。不引入新的组件体系，图标沿用设计系统资产。

**固定与交给 Codex 决定的部分**

- 固定：run-bar 与画布首屏可见；画布高度不小于20rem；无页面横向溢出；字号不低于.875rem；四种模式及其事实；窄屏抽屉的焦点与视口保留；状态语义与指标粒度；只读执行与查询契约不变。
- Codex 决定：具体图标与文案键（需补全各 locale）、精确像素与间距、气泡与抽屉的组件选择、适配视图参数、DOM 数据属性命名（以 QA 已写测试消费的为准，不改测试）、结果坞默认高度、记录与详情是否合并标签。
- 验收仍用真实浏览器视口，对画布 DOM 矩形与视口求交，不以本节推导值代替。

#### 结构契约与排布规则

本节补充上一节：上一节给出预算与表达，本节定义结构、状态归属、事件与引用，是 Codex 实现的骨架依据。名称沿用现有 explorer-state 与各 Block 的 props，不另立第二份类型；与源码不符时以源码为准并回报设计。

**1. 结构树与引用规则**

```text
DatabasePage                      identity：标题、工具 Tab、环境芯片
└ ExplorerWorkspace               状态所有者：场景、模式、会话、选择、请求
  └ DatabaseExplorerLayout        布局所有者：区域、断点、披露、焦点回收
    ├ [run-bar]       QueryRunnerBlock
    ├ [status-strip]  ExecutionSummaryBlock
    ├ [scope]         GraphScopeBlock
    ├ [canvas]        RelationshipCanvasBlock
    ├ [detail]        EntityInspectorBlock
    ├ [results]       ResultsPanel：records 分区 ResultRecordsBlock，analysis 分区 QueryDiagnosticsBlock
    └ [dock-bar]      布局自有：scope、detail、results 三个入口
```

- Block 之间不互相引用，只通过 ExplorerWorkspace 的选择、会话和请求通信。
- Layout 只接收槽位节点与披露信号，不读取执行数据，不持有业务状态。
- 每个区域根节点带稳定的 data-region，取值等于槽位名。若 QA 测试已使用其他属性名，以测试为准。

**2. 状态归属**

| 状态 | 所有者 | 保留范围 | 说明 |
| --- | --- | --- | --- |
| scenarioId、mode | URL（nuqs） | 分享与刷新 | 现有 explorerScenario、explorerMode |
| 会话 | ExplorerWorkspace，按场景分开 | 页面内存 | draft、已执行参数、pendingRequestId、error、execution、lastSuccessfulExecution、selection、selectedRow、selectedStatementId、visibleEntityIds、positions（按模式）、pinnedIds、collapsedIds、expandedRecords |
| resultView | ExplorerWorkspace | 页面内存 | records 或 analysis |
| 披露 | DatabaseExplorerLayout | 页面内存 | 宽屏：scope、detail、results 各自开合。窄屏：activeDrawer 为空、scope、detail、results 之一 |
| 参数气泡、指标气泡、搜索词 | 各自 Block 本地 | 随 Block | 关闭不重置草稿，不影响 pending |
| 视口、缩放 | RelationshipCanvasBlock 本地 | 随画布挂载 | 画布不因披露或抽屉而重挂载 |
| 派生量 pending、stale | ExplorerWorkspace 计算 | 不存储 | pending 为有 pendingRequestId；stale 为 pending、有 error 或参数与已执行不同 |

- 披露状态不进入会话。切换场景只切换会话，披露保持。
- 选择不因披露关闭而清除。选择的目标在新运行结果中不存在时才清除。

**3. 区域排布（线框，基于推导预算）**

```text
≥1200（1440×768）                       768–1199（1024×768）
+--------------------------------+      +--------------------------+
| identity                       |      | identity                 |
| run-bar                        |      | run-bar                  |
| status-strip                   |      | status-strip             |
| scope | canvas        | detail |      | canvas        | detail?  |
|  15rem|  1fr          | 20rem  |      |  1fr          | 需≥24rem |
| results dock 标题条（收起）      |      | results dock 标题条       |
+--------------------------------+      | [scope 抽屉入口在 canvas 工具条] |
                                        +--------------------------+

<768（390×844）
+------------------+
| identity（2行）    |
| run-bar（2行）     |
| status-strip     |
| canvas 工具条     |
| canvas 图面       |
| dock-bar         |
|  实体|详情|结果   |
+------------------+
```

- 网格行：auto、auto、auto、minmax(20rem,1fr)、auto。canvas 行是唯一可伸缩行。
- detail 在1024停靠的前提是画布宽度不低于24rem，否则回退为抽屉。1024下常见回退，Codex 以实测决定。
- 抽屉是覆盖层，不占用网格行，不改变 canvas 尺寸。

**4. Block 契约**

| Block | 接收 | 发出事件 | 本地状态与方法 | 不做 |
| --- | --- | --- | --- | --- |
| QueryRunnerBlock | scenarios、当前场景、draft、pending、stale、error、参数数量与校验状态 | 场景切换、草稿变更、运行（metrics 或 metrics-and-plan）、停止等待、参数无效（带首个无效字段名） | parametersOpen；响应 Workspace 的「打开参数」请求并聚焦首字段 | 读取记录、保存已执行参数 |
| ExecutionSummaryBlock | execution 摘要、覆盖、stale、pending | 打开分析 | metricsOpen | 计算新指标、跨语句汇总口径变更 |
| GraphScopeBlock | 结构图、查询图、visibleIds | 范围变更、实体选择 | 搜索词 | 读取记录 |
| RelationshipCanvasBlock | mode、结构图、查询图、会话切片（execution、selection、positions、pinned、collapsed、visible、selectedRow、selectedStatementId、expandedRecords） | 模式切换、选择、位置变更、固定、折叠、展开已加载记录、带计划运行 | 视口、图例；响应 Workspace 的「定位」请求（选择目标加递增计数）平移聚焦，不改缩放 | 因披露变化而适配视图 |
| EntityInspectorBlock | selection、结构图、查询图、execution | 选择（用于导航到关联对象）、返回上一选择 | 一步选择历史 | 补读缺失数据、重新归因语句成本 |
| ResultsPanel | resultView、execution、lastSuccessfulExecution | 分区切换、选行、选语句、在图中定位（带选择目标）、修改参数 | 表格内部滚动与过滤词 | 执行查询 |
| DatabaseExplorerLayout | 各槽位节点、选中名称标签、披露请求（面板名加递增计数）、结果是否可用 | 无业务事件；披露变化可选上报 | 披露状态、触发者记录、断点、可用高度 | 读取执行数据、重挂载 canvas |

**5. 选择联动矩阵**

| selection 种类 | canvas | detail | results | scope |
| --- | --- | --- | --- | --- |
| entity | 节点选中并居中 | 实体列与关系证据 | 无变化 | 该项高亮 |
| column | 节点内字段行高亮 | 字段来源与依赖 | 若对应记录行存在则选中行 | 无变化 |
| record | 记录节点高亮 | 记录字段值与状态 | records 分区选中行 | 无变化 |
| relationship | 边高亮 | 双向基数与证据 | 无变化 | 无变化 |
| statement | 在计划与查询模式标注参与实体 | 语句 SQL、参数、指标与范围 | analysis 分区选中语句 | 无变化 |
| plan-node | 计划节点高亮 | 计划原文、索引依据、匹配状态 | analysis 分区选中所属语句 | 无变化 |
| 空 | 无选中 | 空态提示 | 无变化 | 无变化 |

选择由 ExplorerWorkspace 统一写入会话。表格选行与图选择互为同一选择，不各存一份。

**6. 披露与焦点状态机**

| 条件 | 事件 | 结果 |
| --- | --- | --- |
| 宽屏 | 点击节点或记录行 | 选择写入会话，detail 自动展开 |
| 宽屏 | 点 scope、detail、results 开关 | 对应区域独立开合；detail 关闭不清选择 |
| 窄屏，无抽屉 | 点击节点 | 只选中，dock-bar 的详情入口显示选中名称，不开抽屉 |
| 窄屏，无抽屉 | 点 dock-bar 入口，或再点已选节点，或点指标气泡里的「分析」 | 打开对应抽屉，记录触发者，焦点移到抽屉标题 |
| 窄屏，抽屉开 | Esc、关闭按钮、遮罩 | 关闭，焦点回触发者；由节点打开则回该节点 |
| 窄屏，抽屉开 | 点另一个入口 | 当前抽屉关闭并打开新抽屉，触发者记为新入口 |
| 窄屏，抽屉开 | 抽屉内「在图中显示」 | 关闭抽屉，canvas 定位到目标，焦点回该节点 |
| 任意 | 抽屉开合、断点切换 | 不触发适配视图、不重排、不清选择与草稿 |

**7. 关键事件时序**

1. 运行：点击运行，参数校验。无效则发出参数无效，打开参数气泡并聚焦首个无效字段，不发请求。
2. 有效则生成 requestId，会话进入 pending，旧结果保留，画布与披露保持不变。
3. 返回后按 requestId 匹配。不匹配的迟到响应丢弃。匹配则写入 execution，成功时同步 lastSuccessfulExecution。失败时保留旧成功结果并标旧 run。
4. 结果区关闭时不自动打开。status-strip 更新，记录与分析按需由用户打开。
5. 新结果中不存在原选择目标时清除选择并回到空态，存在则保持并更新 detail。
6. 空结果：results 显示0行和场景给出的边界说明，提供「修改参数」，触发参数打开请求。

**8. 交给 Codex 的实现映射**

- 现有 DatabaseExplorerLayout 的 header、summary、navigation、inspector 槽位改为 run-bar、status-strip、scope、detail，并新增 dock-bar。panel 开合与焦点回收留在 Layout，Workspace 改为发出披露请求，不再持有 inspectorOpen。
- 披露请求、参数打开请求、定位请求都以名称加递增计数表达，不用命令式 ref；具体 props 名由 Codex 定。
- 以上契约不改变查询、执行、指标语义和服务端 DTO。

**实现边界（zoniho，2026-11-02）**

当前 UI 按本节实现命名槽位、Layout 披露所有权、局部参数层、单行指标、短运行 ID/完整复制、桌面按空间分配的结果坞、移动 dock 和保持挂载的命名抽屉。初始只有 canvas；结果不因执行自动打开。结果坞只有在可分配至少10rem且图面保留20rem时停靠，否则使用结果抽屉。参数仅在≥1200px且数量≤2时内联，其他情况为运行条下的局部气泡；0参数无入口。单击图节点更新选择，窄屏再次点击或详情入口才打开；关闭后恢复触发焦点，尺寸变化不调用 fitView。窄屏首次布局使用TB，后续视口变化不自动重排。记录与计划分析支持显式「在图中显示」，使用本次已加载图节点，不补读记录。

| 设计目标 | 当前 native 支持与本次边界 |
| --- | --- |
| 字段输出、筛选、排序等全部依赖 | `DatabaseQueryGraph` 提供 outputs.sources 和 joins.fieldPairs；UI 标识实际输出、连接参与字段和相关语句。筛选/排序依赖未进入DTO，仍为后续契约目标，不从 SQL 猜测。 |
| value/null/not_selected/not_loaded/redacted 完整状态 | 当前 nodes.cells 为 `DatabaseCell` 标量；展示实际值/NULL、已加载范围与缺值，不制造未加载或脱敏状态。完整值状态仍为后续DTO目标。 |
| 新运行保留仍存在的选择 | 本次保持既有 `transitionExplorerSession` 的完成语义；新执行重置行/选择，披露、模式切换、抽屉开合保留同次执行的图位置、行、字段和语句。跨新执行的条件保留为后续状态规则目标。 |
| 抽屉打开时避开被遮节点 | 本次打开/关闭不改变缩放或位置；显式定位动作才平移聚焦。根据遮挡自动平移不是现有事件合同的一部分，仍为后续交互目标。 |
| D1/KV 名称芯片 | 当前紧凑身份区使用本地化「数据库环境」入口，完整实际资源名、Overview 和配置保持在原资源组件的抽屉内；不硬编码资源标识。独立名称芯片为后续安全摘要输入目标。 |
| 全部披露条件下单一实例 | 在同一断点下抽屉/侧栏的开合保持Block挂载；跨停靠阈值切换时，父级会话仍保留业务状态，Block内部搜索词可能重新初始化。 |

**工作区实际验收（2026-11-02）**

独立冻结候选第二轮生产构建与12条数据库E2E通过；其中探索器6条、原Studio6条。首轮发现的内联参数堆叠和网格min-content裁切已修复，验收同时计算viewport与所有裁切祖先的交集，并验证图面完整宽度，未降低320px标准。

| 实际视口与主题 | 图面可见高度 | 图面完整宽度 | 页面scrollY |
| --- | --- | --- | --- |
| 1440×768，浅色 | 345px | 1102px | 0 |
| 1024×768，浅色 | 375px | 686px | 0 |
| 390×844，浅色 | 404px | 364px | 0 |
| 390×844，en/es/zh暗色，各自测量 | 404px | 364px | 0 |

真实团队结果、字段含义/原始值、索引计划、草稿变更旧结果标记与重跑、只扩展实体不发业务请求、Kathmandu日期到ISO/Unix秒传输均通过。移动端实际打开/关闭实体、详情和记录，核对同run/行/位置/viewport/pin/折叠与焦点恢复；业务POST保持一次。计划失败保留记录和迟到响应丢弃使用明确标记的synthetic DTO，不冒充真实后端故障。

12张最终PNG已逐张查看，几何JSON与图片保留在 `tmp/database-workspace-acceptance-20261102/checkpoints/`；命令、首轮RED、修正与整仓检查限制见 [工作区集成验收](../../.controller/database-inspection/tasks/graph-workspace-integration.md)。以上仅证明所列本地候选和场景，不表示线上性能或全部目标DTO能力已实现；上表实现边界继续适用。

### 目标与现有接入点

完整路径：选择场景 → 理解查询子图 → 输入参数并执行 → 查看具体记录关联 → 定位字段含义 → 查看这次执行的读取量、时间和索引路径。手动添加实体只扩展观察范围，读取额外记录须有显式操作。

| 现有来源 | 已有能力 | 本次需要扩展 |
| --- | --- | --- |
| `apps/starter/db/dictionary/index.ts` 与邻近 metadata | 实际字段、类型、主键、空值、说明和引用文本 | 结构化关系、唯一键、复合键及机器可读的格式标识 |
| `apps/starter/db/schema.ts#relations` | ORM 关系方向、角色和 optional 信息 | 规范化为图关系，并与数据库约束证据区分 |
| `database-inspector/scenarios.ts` | 白名单、参数、涉及表、权威读取及表格结果 | 查询角色、字段来源、结果身份和执行观测 |
| `database-studio.ts` | D1 `rows_read` / `rows_written` 汇总 | 作为 D1 观测接入参考，不能改变第三方 Studio 的 BFF 响应协议 |
| `database/studio.client.tsx` | SQLite adapter 的 EXPLAIN fallback | 复用执行计划的分析思路；新工作区消费自有序列化契约 |
| `packages/saas-cloudflare/src/database/index.ts` | 请求内 D1 session 与 Drizzle client | 定向提供可观测读取接入点，保留现有 session 语义 |

采用 React Flow 的 HTML 节点与 SVG 连线，首版用 Dagre 布局；端口级复杂布线出现明确需求后再评估 ELK。沿用 Ant Design、共享后台 provider、locale catalogs 和 nuqs，不替换 Studio，不新增数据库迁移、运行记录持久化、公共 API 或 MCP 工具。图组件仅在数据库页客户端按需加载。

### 四种图与共同身份

| 模型 | 粒度与关键数据 | 不能混淆的事实 |
| --- | --- | --- |
| SchemaGraph | 表、列、主键/唯一键、字段组关系、可空性、说明、来源 | 数据库约束、ORM 逻辑声明与业务说明各自有来源；`one()` 不直接证明全局 1:1 |
| QueryGraph | 查询中每次出现的表/别名、连接角色、返回/筛选/排序字段及计算输出 | 一个表可能出现多次；逻辑关系箭头不表示数据库物理执行顺序 |
| ResultGraph | 根记录、实体记录、结果组、计算结果、字段值、实际匹配关系、加载范围 | 实体记录使用主键身份；聚合结果不能冒充原始实体行 |
| ExecutionPlan | 每条实际 SQL 的计划树、SCAN/SEARCH、索引、临时排序及未识别节点 | 计划解释访问路径；算子实测行数/时间没有来源时保持不可用 |

身份关系：`scenarioId → runId → statementId → planNodeId`；`queryOccurrenceId` 标识表在查询中的角色；`entityRecordKey` 是表标识和完整主键值组。相同实体在成员用户、邀请人等角色下可有不同展示实例，但共享实体身份。没有主键的计算结果使用本次运行内的输出标识，不提供伪造的实体定位。

| 契约对象 | 最小字段草案 |
| --- | --- |
| `EntitySchema` | id、physicalName、label、description、source、columns、keys；key 包含完整列组、primary/unique 类型及可用的条件约束 |
| `ColumnSchema` | id、physicalName、dataType、nullable、format、description、source；format 是稳定机器标识，显示说明再翻译 |
| `SchemaRelation` | id、role、fromColumns、toColumns、toPerFrom、fromPerTo、evidence；两个方向的基数均为 min/max，允许 unknown |
| `QueryOccurrence` | id、entityId、alias、role、queryStepId；同表不同角色不能只用 entityId 标识 |
| `QueryJoin` | id、fromOccurrenceId、toOccurrenceId、joinType、fieldPairs、schemaRelationId；关系引用可空，保留非外键连接 |
| `QueryOutput` | ordinal、key、label、description、valueSources、dependencies、kind；valueSources 对应字段值来源，dependencies 分别表达筛选/连接/排序依赖 |
| `ResultNode` | id、kind、occurrenceId、entityRecordKey、resultRefs、loadState；kind 为 entity/aggregate/computed/group，字段值引用同次输出 |
| `ResultEdge` | id、fromNodeId、toNodeId、queryJoinId、schemaRelationId、loadState；只表达实际返回的匹配或显式已加载关系 |
| `ResultCoverage` | rootSelection、displayedRows、entityCount、truncated、unmappedOutputs；记录哪些关联完整、哪些尚未加载 |

实体字段值用 `resultRefs` 指向结果位置和列键，或同次执行明确提供的有界中间输出；不为填图补跑查询。目标读取没有投影出身份字段且无法可靠恢复时，只展示结果节点并声明身份未知。身份字段需要加入投影的场景，修改共享查询定义并展示实际执行的投影，不能声称 SQL 完全未变。

SchemaGraph 中关系记录完整的 `fromColumns` / `toColumns`，两个方向分别声明每个对象可对应的最小/最大数量及证据。来源包括数据库外键、唯一约束、ORM 声明及显式业务说明；无法证明的基数标为未知。多对多默认保留中间实体及其属性，概览才允许折叠。

QueryGraph 的投影和实际执行引用同一查询构造函数；只补充程序不能推导的业务描述和结果来源，不另写一份 where/order/limit。连接、筛选依赖和输出值来源分别表达。查询连接可独立于数据库外键；不能仅凭两个字段值相等就生成结果关系。

ResultGraph 区分 `value`、`null`、`not_selected`、`not_loaded`、`redacted`。关联状态区分未加载、已加载无匹配、已加载有匹配、被截断及失败。字段同时保留原始值和格式标识，显示值由统一格式化器生成。现有单元格类型不覆盖嵌套结果时，使用有界 JSON schema 显式扩展，不把嵌套 JSON 字符串猜成实体。余额等计算结果展示计算说明与可证明的来源，未返回底层行时只标来源表。

```mermaid
flowchart LR
    Schema[Drizzle 与业务字典] --> Catalog[SchemaGraph]
    Definition[场景与共享查询构造函数] --> Logical[QueryGraph]
    Definition --> Execute[只读场景执行]
    Execute --> Data[ResultGraph]
    Execute --> Observe[StatementExecution 与 D1 meta]
    Observe --> Explain[实际 SQL 和绑定参数的 EXPLAIN]
    Catalog --> Workspace[关系探索工作区]
    Logical --> Workspace
    Data --> Workspace
    Observe --> Workspace
    Explain --> Workspace
```

### 性能数据的口径和归属

| 指标 | 事实来源和显示名称 | 统计边界 |
| --- | --- | --- |
| `rowsRead` / `rowsWritten` | D1 meta，读取/写入行数 | 每条 SQL 的平台计数，不是某个实体的去重行数，也不是每个计划节点的计数 |
| `sqlDurationMs` | 优先 `meta.timings.sql_duration_ms`，缺少时使用 `meta.duration` 并保留来源 | SQL 执行时间；两个字段不相加 |
| `bindingWallMs` | Worker 单调时钟包围一次 binding await | 含往返、等待、返回等开销；不把与 SQL 时间的差值直接命名为网络耗时 |
| `scenarioWallMs` | 参数和权限验证完成后，到场景读取与结果投影完成 | 包含串并行读取及应用计算，不包含其后计划采集；与浏览器请求时间分开 |
| `requestWallMs` | 浏览器发起请求到响应解码完成 | 包括权限检查、业务读取、诊断、传输和解码；不是 SQL 时间 |
| `returnedSqlRows` | 本次 SQL 返回行数 | 与去重实体数、页面显示行数、嵌套 JSON 中的记录数区分 |
| `displayedRows` / `entityCount` | 场景结果和 ResultGraph | 只描述展示范围；`limit+1` 探测行计入实际 SQL 工作但不计入显示行 |
| `attempts` | D1 `total_attempts` | D1 的其他 meta 指标仅对应最后一次引擎尝试，不乘以次数推算完整重试成本 |
| 索引与访问路径 | 同 SQL、绑定参数的 `EXPLAIN QUERY PLAN` | 单独采集的计划证据，可能与先前执行时刻存在变化；不是执行跟踪 |

汇总只累加互不重复的目标 SQL 观测。权限检查、schema 检查、EXPLAIN、额外 COUNT 和补充记录读取分别记账。并行语句的 bindingWallMs 或 sqlDurationMs 之和不称为请求耗时。部分语句缺失指标时显示已观测小计和覆盖范围；不把未知补成零，也不宣称完整总成本。

`读取/返回比 = rowsRead / returnedSqlRows`，分母为零时不计算。该比率按 SQL 行粒度显示；聚合、JSON 嵌套与业务计算附带各自结果语义，不自动判为低效。小表 SCAN 可能合理；`SCAN USING INDEX` 仍是扫描，`SEARCH` 也不保证耗时低。首版以事实标记解释行为，不给无依据的红色性能评分。

D1 不提供的逐算子实际访问行数、循环次数、时间及逐字段成本，不从语句总量按比例分摊。表节点可显示“参与语句 S1，读取量见 S1”；跨表 JOIN 的整体数值放在语句范围。只有实测语句明确只访问一个表时，才可附带展示该语句指标，仍标明粒度。字段点击定位其来源和相关计划步骤，不显示伪造的“这个值单独耗时”。

保留完整 EQP 行与解析结果；先支持 SCAN、SEARCH、覆盖索引、临时 B-tree、子查询等明确模式，未知格式保留原文。表别名映射状态为 matched/ambiguous/unmapped；不能唯一映射时不高亮错误实体。代码字典和线上实际索引可能不同，执行计划中的索引先作为线上证据展示；需要核对定义时仅检查相关表并在本次诊断中复用结果。

### 执行契约草案

新工作区使用私有 `POST /api/browser/database/explore`，`POST /api/browser/database/scenarios` 继续返回原表格协议。唯一操作声明位于 [`packages/saas-server/src/contracts/browser/database-inspector.ts`](../../packages/saas-server/src/contracts/browser/database-inspector.ts)，原生绑定位于 [`packages/saas-server/src/runtime/http/browser/database-inspector.ts`](../../packages/saas-server/src/runtime/http/browser/database-inspector.ts)，客户端共用 `browserHttpClient`；不加入公共或管理 OpenAPI、SDK、CLI 和 MCP。内部输出沿用原生 `type<DatabaseScenarioResult>()` / `type<DatabaseScenarioExecution>()`，保留静态类型，不执行运行时输出校验。页面服务端读取字典、结构图和场景目录，不为初始化读取另建 HTTP API，也不增加通用版本层。

两个请求均在原 `{ id, parameters }` 上显式传入 `locale`，限定为配置中的语言枚举；explore 另加 `requestId` 与 `diagnostics: "metrics" | "metrics-and-plan"`。requestId 只用于前端关联迟到响应；服务端生成独立 runId。参数继续使用场景专用 Zod schema，不接受客户端 SQL、函数名或未经注册的表名。所有字符串、数组、计划输出、图节点和关系数量都有明确上限；源字段限额引用既有常量，图预算另由本模块一处声明。

首版沿用场景结果最多100行。视图初始聚焦一个根记录，渲染预算先取100个实例节点、200条边；观测预算先取100条目标语句、500个计划节点。视图超预算折叠已返回记录，观测超预算标记截断和 partial，不修改业务查询的筛选、限额或执行次数，也不把未观测部分计为零。这些预算只限制临时展示/观测，不对持久业务数据增加容量约束。

响应承载 `run`、`result`、`graph` 和 `diagnostics`。原表格只消费同一份 result；图通过输出映射引用它，不维护另一份独立查询结果。以下接口仅说明关键语义，完整的有界 schema 和推导类型在实施时落到原生契约：

```ts
interface StatementExecution {
  id: string;
  queryStepId: string;
  purpose: "scenario" | "diagnostic" | "expansion";
  source: string;
  sql: string;
  parameters: DatabaseCell[];
  occurrenceIds: string[];
  startedOffsetMs: number;
  bindingWallMs: number;
  sqlDurationMs: number | null;
  sqlDurationSource: "timings" | "duration" | "unavailable";
  rowsRead: number | null;
  rowsWritten: number | null;
  returnedSqlRows: number | null;
  attempts: number | null;
  counterScope: "last_engine_attempt" | "unavailable";
}

interface QueryPlanNode {
  id: string;
  parentId: string | null;
  statementId: string;
  kind: "scan" | "search" | "temp_btree" | "subquery" | "other";
  occurrenceId: string | null;
  mapping: "matched" | "ambiguous" | "unmapped";
  indexName: string | null;
  covering: boolean | null;
  detail: string;
}
```

每份计划另外携带采集时刻、所分析 statementId、可用的引擎版本及原始 `{id,parent,notused,detail}` 行。`QueryPlanNode.id` 在运行和语句内唯一，保留原始 ID 映射；不添加没有证据的实际扫描/耗时字段。

| 响应部分 | 必需语义 |
| --- | --- |
| `run` | runId、requestId、scenarioId、代码/场景修订、环境、起止时刻、规范化参数快照、场景耗时、执行状态 |
| `result` | 原场景表格输出及原有截断说明；读取失败时为空，不能沿用旧运行的成功结果 |
| `graph` | 根选择、结果节点/关系、字段来源、已加载/截断范围；无法还原关系时明确覆盖不足 |
| `diagnostics.statements` | 每次真实 SQL 各一份 StatementExecution，重复 SQL 的独立调用分别保留 |
| `diagnostics.plans` | 计划采集状态、原始证据和可解析节点，支持未请求/成功/失败/部分解释 |
| `diagnostics.coverage` | 语句捕获、meta、字段来源、计划映射分别为 complete/partial/unavailable，附稳定原因码 |
| `diagnostics.summary` | 目标 SQL 已观测小计、诊断额外开销、平台重试限制；不掩盖缺失覆盖 |

`metrics` 只收集同次执行中可得到的指标；`metrics-and-plan` 在目标读取完成后，对已捕获的实际 SQL/绑定参数采集 EQP。优先保留真实查询原有 session 行为，不能用诊断语句提前改变 session 的访问顺序。计划与目标执行不承诺同一瞬时快照，额外诊断时刻明确展示。

查询成功而 EQP 失败：返回结果，计划单独标失败。目标查询失败：保留已完成语句的可用观测，以 HTTP 200 返回带关联 requestId 的失败 execution 数据和稳定 failureCode，不返回数据库内部异常；准入、输入和传输错误采用共享 problem 响应。错误状态不把旧结果显示为当前结果。沿用 cookie session、live-admin、Origin、有界输入和 no-store 保护。SQL/参数/数据只发给当前授权页面，日志及 trace 沿用 `docs/runtime/tracing.md` 的低基数要求，不记录这些值。

已返回关系的展开为本地操作。未加载关系需要后续私有扩展入口，输入只允许 scenarioId、重新验证的原参数、已登记 relationId、父记录键和有界分页信息；服务端重新确认父记录属于该场景范围。它产生新的 runId，并用 parentRunId 关联旧运行，标明“补充读取”和时间，不声称原结果快照仍未改变。原 runId 不是授权令牌；首版不建立长期运行记录仓库。

### D1 与 Drizzle 的执行接入

先验证观测接入，再扩大场景覆盖。当前安装版本的 `drizzle-orm/d1/session.js` 在部分 select 路径调用 `.raw()`，另一些 `.all()` 路径只向上返回 results；它们都可能使 meta 无法到达领域服务。单靠 Drizzle logger 或 `.toSQL()` 不能取得真实读取量。

首批可观测场景让共享读取函数接受显式执行依赖，由一次 D1 调用同时取得结果和 meta，再走原权威映射。查询构造、日期/boolean/JSON 编解码和业务规则只保留一份。对直接使用 `.all()`/`.run()` 的路径优先复用已公开能力；对 Drizzle `.raw()`、嵌套关系和重名投影，必须先做结果等价性验证，再决定能否提供同次 meta。不能用对象键顺序重建含重名列的结果来冒充兼容。

不能可靠接入的服务仍可执行，声明指标覆盖 partial/unavailable。禁止为了获取指标再执行一遍目标 SELECT，也不修改全局 D1 binding、使用未公开内部接口或打开全局 SQL 日志。显式执行依赖只逐个接入已选择的领域读取；跨多个底层读取的服务在全部覆盖前不报告完整总量。

已有业务步骤的顺序、并行、批处理和 session 保持不变。重复调用由真实 queryStepId、因果来源和执行区间归组；仅 SQL 文本相同可提示“重复语句”，不能直接断言 N+1。平台自动重试与应用发起的新调用分开记录。用户再次执行产生新 runId，只有参数、分页、查询修订、环境等口径一致时才允许比较；线上数据和冷热状态可能变化。

性能采集不自动运行全表 COUNT、统计分布或创建索引。初次执行对读取耗时没有已知保证，LIMIT 只限制结果量，不保证扫描量。首版不循环跑基准测试，也不增加索引自动修复。

### 页面 Layout、Block 与契约

Page 保留服务端初始化，`DatabaseExplorer` 客户端协调当前场景、参数草稿、运行快照、选择和请求状态。`DatabaseExplorerLayout` 用 header/navigation/canvas/inspector/results 命名槽位拥有空间、伸缩和滚动；Block 拥有能力；节点和连线是纯展示组件。

| Block | 输入与职责 | 输出事件与交互 |
| --- | --- | --- |
| QueryRunnerBlock | 场景、参数 schema、草稿、pending、上次参数快照 | 修改参数；执行查询；执行并采集计划；显示草稿与上次结果不一致 |
| ExecutionSummaryBlock | 当前 run、诊断小计、coverage | 查看语句数/SQL时间/场景时间/读取行数/返回数；点击指标定位对应语句；诊断开销本地披露 |
| GraphScopeBlock | 实体目录、QueryGraph、可见/固定实体 | 搜索、添加、移除、仅查询相关、展开一跳；单纯改变结构范围不读取业务记录 |
| RelationshipCanvasBlock | 四种图、当前模式、选择、当前布局 | 结构/查询/数据/执行计划切换；选择节点/字段/关系；固定、折叠、拖动、适配和显式自动布局 |
| ResultRecordsBlock | 同一 result、当前根记录、分页和截断范围 | 选择根记录；表格与图双向定位；本地筛选标明仅作用已加载结果；服务端分页触发新运行 |
| QueryDiagnosticsBlock | statements、plans、当前 statementId | 在结果区的分析标签页展示语句列表、同 Worker 时钟的执行区间、SQL与绑定参数；与计划画布同步选择 |
| EntityInspectorBlock | 判别式 selection、结构说明及当前运行的来源证据 | 查看字段说明/原始值/格式化值、关系基数、索引定义和原始计划；沿已加载关联导航或请求补充读取 |

`selection` 是 entity/column/relation/record/statement/plan-node 的判别式引用，Block 不私自复制另一份选中状态。页面协调一份 currentRun、selectedStatementId、selectedRootRecordKey、visibleEntities 和布局；Block 通过具名回调发出选择、运行、扩展等事件。网络请求由工作区统一协调，避免各 Block 为同一资料重复读取。

桌面顶部同时保留参数和紧凑指标行，主区以画布为中心；实体导航和详情可收起；结果/分析在底部局部切换，不将同一调查拆成多个路由。窄屏将导航、详情和结果区改为局部抽屉，保留当前根记录与执行入口。图标操作有可访问名称，含义和状态不只依赖颜色或 hover。布局尺寸和视觉状态使用当前主题 token。

| 位置 | 合适的信息 | 不应出现的表达 |
| --- | --- | --- |
| 顶部指标行 | 当前执行的语句数、耗时、D1读取量、SQL返回数和覆盖状态 | 用累计 SQL 时间替代请求时间；部分覆盖却叫完整总量 |
| 查询图的语句标记 | 参与的语句 ID；可证明为单表读取时标该语句指标 | 将 JOIN 总读取量重复算到每个表 |
| 执行计划节点 | SEARCH/SCAN、实际计划使用的索引、覆盖索引和临时排序 | 伪造逐节点实测行数、时间或按 ER 箭头排列物理执行 |
| 字段详情 | 含义、单位、原始值、来源表/语句/计划路径 | 声称知道取得这一个值单独扫描了多少行 |
| 数据卡片/记录组 | 具体记录、本次已加载数量、空值/关联状态 | 以当前返回数量改写结构基数 |

### 关键交互和失败状态

| 事件 | 状态变化及可见结果 |
| --- | --- |
| 选择场景 | 读取既有目录中的定义并生成查询子图，不自动执行；场景对应的草稿和布局独立保留 |
| 修改参数 | 草稿更新；旧结果保留并标“上次执行”，不会当成新参数结果 |
| 执行 | 提交规范化参数和 requestId；成功原子替换当前 run；重复点击受控，迟到的旧响应不能覆盖新 run |
| 执行完成 | 默认选一条根记录；少量已返回关联直接展示，更多记录分组；数据视图显式区分实体、结果组和计算节点 |
| 切换图模式 | 保留当前实体/记录焦点；结构、查询和实例布局各自保存；重跑同一图不强制重新布局 |
| 点击语句/计划节点 | 在图、分析列表和详情之间同步定位；有多个候选实体时保留歧义说明 |
| 查看未采集的计划 | 提示本次没有计划，提供“重新执行并分析”；不暗中重跑查询后冒充旧运行的证据 |
| 展开关联 | 已返回的记录本地展开；未加载时显式请求补充读取，单独显示新时刻和成本 |
| 计划采集/解析失败 | 数据结果仍可用；展示原始计划或错误状态，不把不可用指标写成0 |
| 取消等待/离开 | 可中止浏览器等待并忽略响应；不保证已提交 D1 工作停止，不标为数据库已取消 |
| 目标读取失败 | 当前尝试显示失败及已观测部分；旧成功结果保留原运行身份，不混入当前指标 |

nuqs 只保存场景、模式和非敏感的视图选择。参数、SQL、具体记录值及运行数据留在页面内存，不放 URL、localStorage 或共享链接。允许本地保留不含业务值的节点布局。

### 实施顺序与完成边界

| 顺序 | 完整交付切片 | 必须验证 |
| --- | --- | --- |
| 1 | D1观测可行性：一个简单读取、一个实际关联读取 | 结果/指标同次执行；日期/boolean/JSON、重名列与空值映射正确；不同方法的覆盖限制明确 |
| 2 | SchemaGraph + QueryGraph + 团队/成员/用户真实链路 | 结构、查询角色和实例身份正确；可新增上下文实体；中间表和邀请人角色不丢失 |
| 3 | 同一链路的性能视图与详情联动 | 语句级实测、EQP索引路径、诊断开销、重试口径和缺失覆盖正确展示 |
| 4 | 现有四场景定向接入 | 复用原领域规则；多步读取覆盖诚实；余额等计算结果有正确来源且不伪造底层记录 |

结构约束、计划解析、结果归一化、计数汇总和迟到响应选择器使用纯单元测试。集成测试针对真实 D1 验证绑定参数、SQL实际执行次数、meta透传、时间单位、覆盖状态和只读保证；不以本地数据库耗时作为生产性能阈值。浏览器验证选择场景→执行→图表联动→定位索引/字段→参数变更→诊断失败恢复，并覆盖窄屏、主题和locale。线上指标能力仍需授权的远端环境实测，本地meta字段为0不代表线上没有成本。

实施前剩余的主要技术依赖是 Drizzle 同次 meta 接入的等价性验证，以及 EQP 别名映射的受支持范围；它们决定各场景第一版的观测覆盖，不改变结果必须忠实、指标不得伪造的契约。设计文档和源码审阅未证明可视化体验，交付仍需真实渲染与交互证据。

依据：[D1 返回对象](https://developers.cloudflare.com/d1/worker-api/return-object/)、[D1 prepared statements](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)、[SQLite EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html)。D1 重试字段的最后一次尝试口径也见当前 `apps/starter/host/worker-configuration.d.ts` 的 D1Meta 声明；不修改生成文件。
