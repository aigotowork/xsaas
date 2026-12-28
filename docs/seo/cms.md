---
schema: document
description: CMS 构建部署能力、内容提交、独立后处理与定时计划的领域设计
---

# CMS 能力与发布一致性

> [文档地图](../README.md) · [领域入口](README.md)

本设计是[SEO 模型](./README.md)的唯一 CMS 领域设计，承接[提案](../../.controller/seo/proposal.md)。当前首版按[实施交付](../../.controller/seo/implementation-delivery.md)收敛：构建部署开关、现有发布链修复、当前计划令牌；不采用早期草案的 runtime CMS 开关、停用历史、持久 outbox 或租约平台。源码已接线，验证进度与限制由[实施 Task](../../.controller/seo/implementation/cms.md)持有；[设计 Task](../../.controller/seo/tasks/cms.md)保留历史完成状态，不代表实现验收。

CMS 只决定内容持久状态与后处理结果。内容域拥有来源拓扑和路由组合，核心域拥有页面事实与索引决定，检查域拥有实际 HTTP 观察。已保存、已发布、可服务、进入 sitemap、搜索引擎收录是独立事实。

## 领域模型与原生边界

```mermaid
flowchart LR
  Build[同一构建配置] --> Gate[CMS_ENABLED]
  Gate --> Write[管理入口 / CMS 服务 / 定时消费者]
  Gate --> Source[内容域 CMS 来源]
  Write --> DB[(D1 内容事实)]
  DB --> Effects[独立后处理]
  Effects --> Search[搜索投影]
  Effects --> Cache[KV / HTML / Markdown / Workers 清理]
  Source --> Page[统一页面事实]
  Page --> SEO[核心索引决定与公开输出]
  SEO --> HTTP[检查域实际响应观察]
```

内容状态使用既有 draft / scheduled / published / archived；deleted 表示行已删除，不新增状态表。部署能力、内容状态、路径映射和后处理状态互相独立。例如 published 内容没有 Docs 路径，或集合被排除，仍然是已发布；核心决定其公开路径与 sitemap 准入。

| 责任 | 原生事实源 |
| --- | --- |
| 同步构建能力与业务拒绝 | [CMS_ENABLED](../../apps/starter/config/cms.ts)、[assertCmsEnabled](../../packages/saas-server/src/modules/cms/cms-capability.ts) |
| 来源拓扑与适配 | [apps/starter/config/content-sources.ts](../../apps/starter/config/content-sources.ts)、[内容设计](./content.md)、[CMS 来源](../../packages/saas-server/src/modules/content/sources/cms.ts) |
| 内容提交与立即发布 | [mutations](../../packages/saas-server/src/modules/cms/entry/mutations.ts)、[publishing](../../packages/saas-server/src/modules/cms/entry/publishing.ts)、[versions](../../packages/saas-server/src/modules/cms/entry/versions.ts) |
| 后处理报告与执行 | [纯词汇](../../packages/saas-server/src/modules/cms/cache/cms-mutation-report.ts)、[请求内报告](../../packages/saas-server/src/modules/cms/cache/cms-cache-purge-report.ts)、[失效链](../../packages/saas-server/src/modules/cms/cache/cms-cache-invalidation.ts) |
| 定时计划与交付 | [计划选择器/消费者](../../packages/saas-server/src/modules/cms/publishing/cms-scheduled-publishing.ts)、[Queue 负载](../../packages/saas-server/src/modules/scheduler/jobs.ts)、[通用调度](../../packages/saas-server/src/modules/scheduler/scheduler.ts) |

### CMS 逐条 SEO 的实际支持

[CMS 来源适配器](../../packages/saas-server/src/modules/content/sources/cms.ts)将 entry.title、seoDescription、featuredImage 映射为页面标题、描述和图片，当前 `PageFacts.seo` 为 `{}`。集合 indexing/sitemap 政策来自 content.config，页面的发布状态、路径映射与真实语言继续参与核心准入规则。

首版没有稳定的逐条 noindex、sitemap exclude 或 canonical override 字段、编辑入口和提取契约；不能将 MDX frontmatter / 代码页声明的覆盖能力也宣称为 CMS 已支持。自动 canonical 仍由核心按真实路径、语言和 fallback 规则生成，缺少的是编辑者逐条覆盖它的能力。已发布未进入 XML 仍可因 unmapped、集合政策或语言等规则解释。

既有 `fields` 是集合自定义内容，当前来源列表读取还显式排除它；不能把任意 JSON 键当已接受的 SEO 契约。逐条高级覆盖列为后续需求，本轮不增加迁移、管理 UI、临时 fields 约定或第二份 SEO 存储。

## 部署配置与能力门禁

`FEATURE_CMS_ENABLED` 默认 true，显式 false 关闭，非法非空值按 false 并保留配置诊断。它是部署能力，变更必须重建部署；后台配置页可说明来源和生效时机，不能即时切换。`FEATURE_SEO_INDEXING_ENABLED` 是独立构建位，默认 false，CMS 开启不意味着允许索引。中央 runtime features 的三个既有键不增加 CMS，不新增每请求 D1 开关读取。

[定义](../../apps/starter/config/definitions.ts)、[resolver](../../apps/starter/config/resolve.ts)、[server source](../../apps/starter/config/source.ts)与 setup 使用同一声明。[readSiteBuildConfig](../../packages/tooling/src/build/site-build-config.ts)按显式 shell → Vite env → Wrangler vars 的优先级解析两个构建位；[Vite](../../apps/starter/host/vite.config.ts)将同一快照注入应用与 OpenAPI 插件，[独立生成器](../../packages/tooling/src/codegen/generate-openapi.mjs)也使用该 helper，子进程显式继承 CMS 快照。setup 同步本地输入、Wrangler vars 与 GitHub variables；CI 需把声明允许的构建变量暴露给构建进程，不能仅提供 NEXT_PUBLIC_* 或只改 Worker 部署后的变量。

`CMS_ENABLED` 是同步无 I/O leaf，应用读取与生成文档共享部署值。未注入的测试/脚本保留 CMS 默认 true；应用不以 runtime env 覆盖已编译结果。缺少必要绑定仍会造成部署或服务错误，不能将 enabled 当完整就绪证明。

| CMS 构建位 / 来源 | 结果 |
| --- | --- |
| true + CMS 来源 | CMS 管理与该来源可用，仍受鉴权、内容状态、路径与 SEO 规则约束 |
| true + MDX 来源 | CMS 管理可用；该公开分区由 MDX 拥有，CMS 存量行不争用其 URL |
| false + 纯 MDX/代码 | CMS 入口关闭，独立内容和 SEO 能力保留 |
| false + 仍启用 CMS 来源 | [拓扑校验](../../packages/saas-server/src/modules/content/configuration.ts)报配置错误；应同步改为文件来源或关闭该集合，不把失败来源当空站发布 |

集合数量、mount/slug 分区和跨来源冲突由内容域唯一处理，本域不复制第二份路由表。

## 关闭矩阵

| 面 | 关闭行为与责任 |
| --- | --- |
| 菜单与 CMS 后台 | sidebar 不展示 CMS；CMS layout 直达返回 404。SEO、配置与其他管理能力保留 |
| 旧 server actions / 服务直调 | entry、版本、标签、导航、CMS 上传/媒体选择、列表与三项 CMS 维护在业务边界拒绝；统一现有 `PRECONDITION_FAILED` 与 `Client.Errors.cmsDisabled` |
| Admin REST / OpenAPI / MCP | 构建不注册 CMS 列表、发布与 search-index/rebuild、search-cache/clear、cms-cache/clear 三项；CMS tag 同步消失。MCP 沿同一文档派生，不做 runtime 文档投影；旧调用受路由/服务守卫拒绝。通信和其他 system 操作保留 |
| 公开 HTML / metadata / JSON-LD / sitemap / llms / Markdown | 内容域在进入 CMS 查询前按构建能力和来源拓扑分派；纯文件/代码来源继续工作。核心与公开产物消费同一来源事实 |
| Docs 搜索 | 只查当前启用来源；CMS 关闭不调用 CMS FTS、不返回旧 CMS 命中，文件搜索由内容域提供 |
| CMS 图片与优化图 | 在限流、bindings、R2 或 transform 前 404 + no-store；共享头像/团队上传独立 |
| 定时发布 | 消费者在读取 D1 前跳过；不发布、不重试该次禁用交付。通用调度仍按原机制交付，见定时政策 |
| 清理与保留 | 已有 repurge 可收尾，不预热 CMS。版本 retention 直接返回 0；数据、版本、导航与被 CMS 记录引用的 R2 对象保留。通用凭据/邮件维护独立 |

R2 orphan sweep 仍遵守现有引用规则，不会删除 `cms_media` 引用的对象。文件来源直接使用共享 bucket 时，须遵守现有媒体登记或禁用 orphan sweep 的运维约束；关闭 CMS 不自动把未登记对象变成受保护媒体。

关闭通过新构建部署生效。普通清理不能阻止旧浏览器响应继续显示，也不承诺新部署前已发出的响应被撤回；不提供即时 runtime off 保证。

## 发布操作与后处理契约

首版沿用既有服务返回值，以 `withCmsCachePurgeReport` 的请求内 scope 添加可选 `cmsMutation`。精确字段与枚举只维护在[纯报告原生声明](../../packages/saas-server/src/modules/cms/cache/cms-mutation-report.ts)，客户端与 API schema 都直接消费它。

- `commit: "committed"` 表示内容事实已经持久；重复发布已 published 行也确认现有事实，不表示每次都新增版本。
- `effects` 是稀疏映射，值为状态字符串：ok / failed / skipped_dependency / scheduled / unconfigured。未记录项不推断成功；同一步多次执行保留最坏状态。
- 效果包括标签/媒体关联、搜索、版本、排程、缓存以及 KV tag、HTML、Workers、warm、延迟再清理。`scheduled` 只表示交付后台工作，不能代表 HTTP 已验证。
- 既有 `cachePurge` 仍兼容原 UI；发布 API 返回 entry 与可选 cmsMutation，不暴露旧 cachePurge 包装字段，schema 见 [adminCmsPublishResultSchema](../../packages/saas-server/src/modules/api/schemas/admin.schema.ts)。

D1 内容写入成功后立即标记事实。每个独立步骤通过 `runCmsPostCommitEffect` 单独结算、记录失败并继续后续步骤，内部异常只进日志。标签/媒体关系、版本快照与排程仍是既有提交后的步骤；报告不把它们描述成与内容行共同原子提交。需要共同成立的 D1 同组变更继续使用既有 batch，跨 D1/KV/Queue/CDN 没有事务。

```mermaid
sequenceDiagram
  participant UI as 编辑器 / API
  participant DB as D1 内容
  participant FX as CMS 后处理
  participant Cache as 搜索与缓存
  UI->>DB: 校验后提交内容
  DB-->>FX: 已持久内容事实
  FX->>Cache: 分别尝试搜索、版本、排程与清理
  Cache-->>FX: 每步独立状态
  FX-->>UI: entry + committed + effects
```

现有反馈展示“内容已保存，部分后处理失败”，刷新后的手递只保留失败布尔值，不建立恢复历史页。管理新增/实质修改 UI 采用已有 Ant Design/Pro 与 [AdminConsoleProvider](../../packages/saas-admin/src/features/_components/console/console-provider.tsx)；本轮只接既有 CMS toast，不新增 provider 或迁移公开界面。

| 操作 | 当前行为 |
| --- | --- |
| create/update/translation/review | 内容提交后分别同步关联、搜索、版本、计划、缓存；同组 slug/review 增加 updateCounter 时重发仍有效的 scheduled 计划 |
| 手工 publish | SQL 条件复核当前状态和 revision；已 published 不再次 UPDATE、不增 revision/history，只尝试取消计划和重算 search/cache |
| 撤回/归档/删除 | 提交后即使搜索失败也继续失效；翻译组删除沿既有 SQL 级联，不因单项搜索失败只删除部分 siblings |
| restore | 是一次新提交，追加版本；恢复到过去 scheduled 日期存为 draft 并返回 scheduleCleared，避免旧快照意外补发 |
| slug / 导航 / 标签 / 媒体 | 沿现有影响集清理相关路径与集合，无法精确枚举时保守清理；不凭空建立历史重定向 |

请求在 D1 提交前失败仍按原错误处理；D1 响应丢失或进程中断无法由本报告判断是否提交。首版无持久 operation receipt/outbox，不提供 unknown 查询端点。调用者须读当前内容确认；任意 create/update/restore 重试不承诺幂等。重试 publish 可修复已发布行的搜索/缓存，不补回已经丢失的历史版本快照。

## 定时计划与重新启用

新计划负载使用 entryId、`planRevision = updateCounter`、`scheduledAt = publishedAt`。普通 build ID 不参与计划校验，所以普通部署不会自行废掉合法计划。计划字段是当前行条件，既有通用 Queue 仍使用小负载，正文留在 D1。

| 当前事实 / 消息 | 消费决定 |
| --- | --- |
| CMS disabled | D1 读取前跳过，此次交付被 ack |
| scheduled + 时间一致 + revision 一致 + 已到期 | SQL 再核对 status/revision/publishedAt 后转为 published |
| published + 时间一致 + revision=planRevision+1 | 只重算后处理，不再次提交发布 |
| 缺令牌、时间/revision 不同、已取消/归档/删除或尚未到期 | 安全跳过 |

选择器与真实消费者位于同一[原生模块](../../packages/saas-server/src/modules/cms/publishing/cms-scheduled-publishing.ts)。发布提交后效果失败使 Queue 重试；重试读取当前事实后只 reconcile。行随后被其他编辑增加 revision 时，旧消息不再有权重放。

重新启用政策是 **catch-up**：仍匹配、已经逾期的新令牌消息在启用后真正交付时可以发布。首版不存停用历史，无法判断到期时间是否落在禁用期间。禁用时已经交付并 ack 的消息不会自动回来；通用调度成功入 Queue 后会删除该 scheduled_job 行，未新增保留或全量恢复扫描。需要运营重新保存计划或明确手工发布。旧无令牌消息同样跳过，重新保存才产生新令牌；没有静默升级扫描。计划入队失败、丢响应和 Queue 重试耗尽不保证自动恢复。

## 缓存收敛与可观察性

首版复用部署/build key 与既有外层缓存策略，不为部署开关统一改成 no-store，不增加 runtime revision key。新 Worker 部署按现有版本隔离外层缓存；HTML/Markdown 等沿既有 build namespace。CMS disabled 的图片拒绝和失败响应仍 no-store。浏览器旧副本不能撤回，跨 colo 传播与旧部署在途请求不在即时保证内。

失效链仍是 KV tags → HTML/Markdown → Workers；任一失败不阻断其他独立清理。initial pass 尽力排入约 120 秒后的 delayed repurge，tag 失败也不妨碍这次尝试；full clear 的目录枚举失败仍尝试固定 scope/page/Workers 清理。warm 仅在 CMS enabled 且依赖清理成功时交付；延迟再清理不 warm、不循环入队。

缓存 TTL 和传播假设由[缓存说明](../runtime/edge-caching.md)、[数据常量](../../packages/saas-server/src/runtime/policy/cache/data-cache.ts)、[响应常量](../../packages/saas-server/src/runtime/policy/cache/cache-control.ts)与 Wrangler Queue 配置唯一维护。本域不把约 120 秒加排队时间当全球 SLA，也不把 Queue 重试次数当成功保证。KV tag、边缘清理成功与最终 HTML/XML 观察分别记录，首版报告只覆盖执行步骤，检查器另读实际响应。

CMS `updatedAt` 包含 review/source-hash 等非正文操作，当前不能直接当可信内容 lastmod。尚无正文/重要 metadata 的可靠修改依据时由核心省略；publishedAt 仅用于真实发布日期。不以配置切换或恢复检查时间伪造文章修改时间。

## 工程交接与验收

当前实现分为父主控的配置/构建/图片/反馈与两个独立子包：[管理门禁](../../.controller/seo/implementation/cms-gates.md)、[生命周期与效果](../../.controller/seo/implementation/cms-effects.md)，实际身份分别是 cmsgates-vamafo、cmseffects-mipe，领域主控为 seocms-mura。共享 schema/runtime store 未扩展；Vite、公开来源、Worker 与最终联测由对应拥有者接线。

门禁/API 文档与效果选择器的针对 unit、独立 OpenAPI 开关生成已有证据。总控隔离串行窗口已完成CMS真实D1/KV接受：版本10、写路径5、延迟再清理9、生命周期3、slug组级联3，共5文件30项通过；发布→搜索失败→清理、撤回/归档、过时/重复消息已有真实绑定证据。首次fixture清理FK失败已修，修后生命周期通过。同命令另有content-source来源枚举失败，由内容域处理，整条命令未全过。完整开关构建、纯文件/混合来源、REST/MCP、实际公开输出和浏览器回归仍由总控整合；精确日志与证据见实施 Task。

未来只有独立需求证明必要时才评估 runtime 停用、持久恢复或历史操作报告；这些均不属于当前首版合同。生产部署、跨地域传播和官方搜索收录尚未验证。
