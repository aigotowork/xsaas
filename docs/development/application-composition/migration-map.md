---
schema: document
description: 当前维护目录到多应用 SaaS 目标的责任与内容迁移对应表
---

# 当前目录到目标目录的迁移映射

> [目标结构](architecture.md#4-最终目录示意) · [服务端设计](server-and-data.md) · [客户端设计](client-and-admin.md) · [迁移阶段](migration-plan.md)

本表以 `a7815ec` 的维护目录和本轮源码采样为依据，保留原始来源与目标拥有者的设计对应；实际批量迁移已由 [XSAASR-1](../../../.controller/application-composition/xsaasr-1/task.md)执行，精确文件去向与后续提取由任务中的原生移动表拥有。覆盖维护根目录、`src` 一级职责、领域/Repo/装配、框架路由、配置与工程工具；模块内部私有文件在执行阶段按真实 import/export/资源使用补精确 relocation 清单。

为缩短表格，下文使用这些目标前缀：`P = apps/starter/`、`S = packages/saas-server/src/`、`C = packages/saas-client/src/`、`A = packages/saas-admin/src/`、`V = packages/saas-vinext/src/`、`F = packages/saas-cloudflare/src/`、`T = packages/tooling/src/`。其他应用使用相同责任结构；不是再复制 starter 的共享实现。

操作分为：**迁移**（保持责任移动）、**拆分**（按拥有者分内容）、**再生成**（改输入后由既有生成器产出）、**保留**（继续当前工程责任）。没有任何一行授权删除旧数据、重置已部署 schema 或发布到云端。

## 1. 维护根目录

| 当前路径 | 目标位置/操作 | 内容处理 |
| --- | --- | --- |
| `src/` | 按下面分表拆分 | 不整体复制到各产品，不整体塞进 server 包 |
| `content/` | `P/content/`，迁移 | 文章/产品文档归 starter；新应用写自己的内容，编译读取机制共享 |
| `public/` | `P/public/`，拆分/再生成 | 品牌、favicon、站点静态资源属应用；Swagger vendor 等从规范源为目标生成 |
| `packages/sdk`、`cli`、`admin-sdk`、`admin-cli` | `P/clients/`，再生成 | 该产品的最终协议消费者，public/admin 独立；不把 starter SDK 当所有产品的 SDK |
| `packages/cli-runtime` | 保留 | Node CLI 公共运行时一份，修正生成消费者引用 |
| `packages/generation` | `T/codegen/api-clients/`，迁移 | 生成依赖/模板共享；包名、版本与输出由应用选择 |
| `packages/client.config.json` | `P/clients/client.config.json`，迁移 | 产品 SDK/CLI 身份、版本、命令和环境前缀归本产品；不作为全工作区唯一配置 |
| `packages/tests` | 相应客户端生成/CLI runtime 测试拥有者 | 工具行为测试共享，某产品真实消费者/E2E 进入该应用测试 |
| `scripts/` | 根薄命令 + `T/` + 各工具拥有者，拆分 | 复用工程实现不继续隐藏在编排脚本；保留受监督命令入口 |
| `tools/` | 独立工作台留 `tools/`，复用插件/检查进 `T/`，拆分 | 具体分表见后文；不把开发工作台当业务产品模块 |
| `tests/` | 共享跨包测试留根；产品旅程进入 `P/tests/` | 相邻单元测试随实现，真实 host/fixture/assertion 保留 |
| `docs/` | 基座说明留根；产品运行/业务说明进 `P/docs/` | 维护文档与可发布 `content` 分开；一条规则只留一个规范拥有者 |
| `metrics/` | 旧记录保留，新记录按 app/部署隔离 | 不覆盖历史，不让两个应用写同一个当前结果 |
| `patches/` | 保留 | pnpm 锁与补丁的安装输入，全工作区一致 |
| `.github/` | 保留并改为共享机制 + 应用目标 | job、artifact、concurrency、selected Wrangler、secrets 和 metrics 均带 app 身份 |
| `.storybook/` | `tools/storybook/`，迁移 | 独立配置与真实组件场景宿主，能选择应用主题/provider |
| `.controller/`、`.sketches/` | 保留 | 记录设计/执行/证据；历史捕获保持历史语义，不进入运行包 |
| `.agent-guides/`、`.agents/` | 保留 | 已安装通用方法和项目技能；仅更新受影响的本地入口/路径 |
| `.paseo/` | 保留 | 本实例 trigger 配置继续单一拥有；本地基线不改变既有独立 GitHub checkout 的权威 |
| `.vscode/`、`.cursor/`、`.claude/`、`opencode.json` | 保留并核对活跃工具路径 | 编辑器/Agent 配置不发布到 SaaS runtime；不顺带修改私有连接 |
| `.git/`、`.codex/`、`.fallow/`、`.wrangler/`、`.playwright-cli/`、`.vitest-attachments/`、`tmp/`、依赖/缓存、私有 env | 本机状态，按原规则保留/隔离 | 不作源码搬迁；不 reset 当前 dev DB；新应用使用自己的状态目录 |

## 2. `src/` 一级职责

| 当前路径 | 推荐去向 | 需要拆开的责任 |
| --- | --- | --- |
| `src/app/` | `P/host/src/app/` + `C/` + `A/` + 产品 `client/admin` | 入口、可复用功能、专属界面四类分开，见路由表 |
| `src/application/` | `S/composition/`、模块组合、`V/`、`F/` 与 `P/server/src/composition.ts` | 通用默认装配共享；产品选择留应用；Next/平台请求适配按环境拆开 |
| `src/lib/` | `S/modules/` 及少量 runtime/client/host 拥有者 | 完整领域迁移，不只搬 service；根散文件见专表 |
| `src/contracts/` | 模块 `operations/` + `S/contracts/` + 应用契约组合 | operation 构造器共享，域声明跟领域；生成入口按应用再生成 |
| `src/repo/` | 对应 `S/modules/<domain>/repository/` | 语义 Repo 契约和实现仍有一个拥有者，不散落到每产品 |
| `src/db/` | 模块表声明 + `F/database/` + `P/db/` | 数据库实例/最终 schema/历史在应用；会话适配在平台；领域表在模块 |
| `src/schemas/` | 各领域纯 schema 子入口 + tooling 输入 | schema 可同时供表单、service 与 HTTP 生成消费，不重复复制 |
| `src/config/` | `S/modules/configuration/` + `P/config/` + `T/config/` | 元信息/解析/运营覆盖共享，具体产品输入与集合归应用 |
| `src/constants/` | 领域 policy/shared vocabulary + `P/config/` + runtime | 品牌、产品目录、权限词汇、技术 TTL 不再混为同类 |
| `src/catalog/` | `P/catalog/` | 已发布商业版本、产品与权益定义，不丢 Git 基线 |
| `src/catalog-bindings/` | `P/catalog-bindings/` | 供应商引用及旧 Price/ref 历史，移动前先改基线读取 |
| `src/catalog-content/` | `P/catalog-content/` | 商品多语言说明随产品，不与基座 UI 文案合并为一份 |
| `src/design-system/` | `packages/ui/src/` + 消费者业务 UI | 原语、主题协议共享；含领域/API 的组件另归 feature 拥有者 |
| `src/components/` | `packages/ui` 或 `C/` | 按实际消费责任拆，不因叫 components 就全部升为 UI 原语 |
| `src/hooks/` | `C/`、`A/`、`V/` 或产品局部 | HTTP/session/反馈无 Next 的部分共享；router.refresh/Actions 留框架适配 |
| `src/state/` | `C/runtime/` 与具体 UI 功能 | 保留会话修订与工作区寿命；客户端 store 不变成权限事实来源 |
| `src/i18n/` | `packages/i18n` + 模块消息 + `V/i18n` + `P` 配置/消息 | 纯运行时、框架绑定、资源、生成四分，见专表 |
| `src/utils/` | 对应领域、`S/runtime/`、`C/`、`V/`、`F/` | 依实际 I/O/运行环境拆分，不建一个拉入所有环境的 utils barrel |
| `src/mcp/` | `S/runtime/mcp/` + 组合入口 | public/admin 隔离，注入对应 API 实例与应用生成文档 |
| `src/api/` | `S/runtime/http/` + 模块接口/协议适配 | gateway、公共管线、原生协议与操作绑定各归拥有者 |
| `src/actions/` | 模块 procedure + `V/actions/` + `P/generated/actions/` | 共享 operation 实现不依赖 Next；生成的 `use server` 桥由宿主拥有 |
| `src/constants.ts` | 产品配置 + 模块 policy + runtime 常量，拆分 | `SITE_*`/repo/key 品牌前缀与限额/协议/TTL 分开 |
| `src/flags.ts` | config 模块 + 目标应用纯能力投影 | 保留 readiness/开关语义，不从某产品常量推导全部包 |
| `src/types.ts` | 领域契约 + 客户端/HTTP 投影 | 避免共享类型继续引用应用 ORM/Next 壳，原生类型不重复声明 |
| `src/proxy.ts` | `P/host/src/proxy.ts` + `V/i18n/` | 薄框架 adapter 与纯 locale 决策分开 |
| `src/README.md`、根相邻测试 | 新拥有者 README/相邻测试 | 维护真实入口与覆盖；不留根假入口指向全部实现 |

## 3. 所有现有 `src/lib/` 领域的去向

下列模块不必变成独立 package。`operations/` 表示现有 public/admin/browser 契约和 procedure 一起归入其领域，浏览器纯入口另受 export/依赖约束。

| 当前领域目录 | 目标拥有者 | 关联内容 |
| --- | --- | --- |
| `account/` | `S/modules/account/` | 账户生命周期、用户管理能力与自己的 Repo/输入 |
| `auth/`、`sso/` | `S/modules/identity/` | 原生认证、proof、会话与 provider 规则；Next cookie 适配到 V |
| `api-keys/` | `S/modules/api-keys/` | key 规则、管理/认证能力；前缀等产品输入来自应用 |
| `oauth/` | `S/modules/oauth/` + 平台 provider 接入 | 保留授权、令牌与保留 KV 空间；协议回调不是普通 CRUD |
| `teams/` | `S/modules/teams/` | 邀请、角色、trial、团队命令及管理能力 |
| `workspaces/` | `S/modules/workspaces/` | 个人/团队语义、访问策略；具体模式来自应用 |
| `billing/` | `S/modules/billing/` | 目录解析/定价/资产/履约/恢复/审计；产品目录本身在 P |
| `promotion/` | `S/modules/promotion/` | 促销、奖励、推荐与原有 Billing 端口；事实归属保持现设计 |
| `cms/` | `S/modules/cms/` | 配置解释、内容/媒体/导航/版本/发布；集合定义在 P |
| `content/` | `S/modules/content/` + `T/content/` | 内容读取/选择共享，MDX 构建期编译与 FS 在工具，文章在 P |
| `seo/` | `S/modules/seo/` + `V/site/` | 内容/检查规则共享，metadata/页面绑定属宿主 |
| `sitemap/` | `S/modules/seo/sitemap/` + host 入口 | 聚合规则共享；输出当前应用来源/URL |
| `public-site/` | `S/modules/public-site/` + `C/site/` + `V/site/` | 数据/纯视图/框架适配分开；产品首页与导航在 P |
| `markdown-pages/` | `S/modules/content/representations/` + host 入口 | Markdown 表示与缓存规则保留，不变成客户端发布内容 |
| `og/` | `S/modules/seo/og/` + `V/site/` | renderer 可复用，颜色/品牌/路径由应用；保留 lazy boundary |
| `email/` | `S/modules/email/` | 收发、投递和解析；发信身份/产品文案在 P，保留流与原生 email 入口 |
| `feedback/` | `S/modules/feedback/` | 幂等提交、管理、联系意图与恢复 |
| `notifications/` | `S/modules/notifications/` | 当前完整领域可直接作为迁移样板，保持快照与已读规则 |
| `analytics/` | `S/modules/analytics/` + `C/analytics/` | 服务端事实/outbox 与浏览器同意/采集分开；事件定义扩展在 P |
| `ai/` | `S/modules/ai/` | provider 端口与使用规则，未配置时的行为继续明确 |
| `admin/` | 各所属领域 `administration/` + `S/modules/diagnostics/` | billing/teams/SEO/promotion 管理回归领域；数据库/系统诊断归 diagnostics；staff principal 归 identity |
| `api/` | `S/runtime/operation/`、principal/errors/scopes | 业务授权与表面准入分开，scope 声明按领域贡献合并 |
| `cloudflare/` | `F/` | Cloudflare provider/zone purge 适配，不让领域自己读全局 env |
| `edge/` | `F/edge/` | 纯 header/入口决策与可信平台字段，保留热路径约束 |
| `assets/` | 按实际环境拆到 F、host 或对应领域 | 通用资源规则不混入产品品牌资源 |
| `browser-assets/` | `C/runtime/assets/` + 宿主构建适配 | build/version 与客户端资源更新；不读取另一应用构建状态 |
| `scheduler/` | `S/modules/scheduler/` + `F/events/` | jobs、paced run、租约/队列语义与平台事件分开 |
| `maintenance/` | `S/modules/maintenance/` | 受信任清理/恢复能力，不能因 UI 不安装某模块丢弃待执行工作 |
| `tracing/` | `F/observability/` 或无平台依赖的 runtime | 保留 span/outcome 原有语义；工具 UI 在工具拥有者 |
| `tests/` | 对应共享边界测试 | 不作为产品运行入口或另一份业务实现 |

## 4. Repo、表声明与应用装配

| 当前路径 | 对应目标 |
| --- | --- |
| `src/repo/account`、`identity`、`api-keys`、`oauth`、`teams`、`workspaces` | 上表相应模块的 `repository/`；原子图和正式 contracts 一起迁移 |
| `src/repo/billing`、`promotion`、`cms`、`email`、`feedback`、`notifications`、`analytics`、`scheduler`、`maintenance` | 相应领域 `repository/`，保持现有条件写入/失败模型 |
| `src/repo/database-inspector` | diagnostics 的存储/只读检查能力；应用 schema/dictionary 注入 |
| `src/repo/query` | `S/runtime/storage/` 的纯查询构件，不能暴露成全域通用 CRUD 服务 |
| `src/db/*-schema.ts`、`common-columns.ts` | 领域的 schema 与共享持久化值，先保持 SQL 名称/关系不变 |
| `src/db/schema.ts` | 拆出模块表，`P/db/schema.ts` 保留最终聚合；应用 literal unions 不反向进入共享存储 |
| `src/db/index.ts`、`d1-write.ts` | `F/database/` 的资源/session 取得与合适的领域存储工具；保留主库/副本分工 |
| `src/db/migrations/` | `P/db/migrations/` 原样迁移，保留两段现有 SQL/snapshot/journal 血缘 |
| `src/db/custom-schema.sql` | CMS 拥有 canonical FTS SQL，应用迁移生成接入其版本化输入；不复制手写 SQL 到各产品 |
| `src/db/dictionary/` | 通用 dictionary/graph 工具 + 应用聚合 metadata |
| `src/db/seed.sql` | starter 的 seed/fixture，基础身份 fixture 可提取共享工具；不把真实应用数据放种子 |
| `src/application/{identity,teams,billing,promotion,cms,content,seo,analytics,communications,scheduler}` | 可复用默认装配进相应模块/`S/composition/`；具体配置与依赖选择进 `P/server/src/composition.ts` |
| `src/application/platform` | F；其中纯应用部署选择在 P |
| `src/application/admin` | 具体领域管理组合或 diagnostics；live-admin 机制保持共享 |
| `src/application/{public,admin,http,http-operation,browser-bootstrap}.ts` | 通用工厂 S + 平台/框架 adapter + 产品组合；不导出初始化好的全局默认应用 |
| `src/application/generated-*` | 按最终应用契约再生成到 `P/generated/` |
| 相邻 Repo/db/application 测试 | 随实现/契约拥有者迁移；跨应用组合用例留共享集成测试 |

## 5. 契约、API 与 Actions

| 当前路径 | 目标 |
| --- | --- |
| `src/contracts/{public,admin,browser,authentication}` 的手写声明 | 对应领域 `operations/` 的纯声明；表面与 auth 语义保持 |
| 各 `index.ts` 域注册根 | 由模块贡献和应用扩展形成应用最终 public/admin/browser 组合；每表面一次登记 |
| `public-operation.ts`、`admin-operation.ts`、`browser-operation.ts`、`operation-policy.ts`、`domains.ts` | `S/contracts/`；叶子 schema 和元数据不可导入实际 provider |
| `src/contracts/openapi.ts` | 应用纯组合输入 + T 的文档投影实现 |
| `src/api/routes/`、`src/api/admin/routes/`、手写 `src/api/browser/` | 相应模块的 procedure/HTTP bindings；通用 browser bootstrap 单独拥有 |
| `src/api/{runtime,middleware}` | `S/runtime/` 的操作/HTTP 管线与错误映射；框架请求取值注入 |
| `src/api/{index,gateway}.ts`、`admin/index.ts` | 完整 server 的可挂载工厂，产品传入所选契约和依赖 |
| `src/api/{openapi,admin/openapi*}` | S 的响应/准入适配 + 本应用生成文档；保持公开/管理隔离 |
| `src/api/resources`、`webhooks` | CMS/邮件/Billing 等原生协议拥有者；raw body/流/签名保留 |
| `src/api/*generated*`、`runtime/generated-router.ts`、`browser/generated-routes.ts`、`admin/generated-*` | 由该应用组合再生成，不能手工复制出多个独立路由事实源 |
| `src/actions/operations/` | 不含 Next 的 procedure 归领域；Next path revalidation/headers/cookies 归 V |
| `src/actions/generated/` | `P/generated/actions/` 再生成，宿主编译入口仍是合法 `use server` 导出 |
| `src/lib/contract-action.ts`、`safe-action.ts` | `V/actions/`；稳定错误码/归一化的无框架部分留 S |
| `src/lib/browser-http-client.ts` | C 的 client 构造/反馈适配 + `P/generated/browser/` 的具体契约投影 |
| `src/mcp/` | S 的可复用派生/分发与 app 自定义工具贡献；不运行时重建 OpenAPI |

## 6. 页面、UI 与 Admin

| 当前路径/场景 | 目标与迁移方式 |
| --- | --- |
| `[locale]/layout.tsx`、RootShell、全局 provider | P host 的唯一文档入口 + V 的通用适配；纯 Intl/theme/provider 提到相应共享包 |
| `(marketing)`、`(legal)` 与产品首页/页脚 | 产品页面与文案在 P host；公共页面块/框架组件按 C/V 复用 |
| `(auth)` | 框架入口在 P host；通用认证表单/交互进 C，原生 API owner 不变 |
| `(dashboard)` 的 teams/billing/promotions、`settings`、notifications | 可复用 SaaS screens 进 C；产品自己的业务工作区进 P client，旧 URL 保留至显式迁移 |
| `(admin)/admin` 的通用壳/sidebar/account menu | A 的可组合管理壳；产品菜单和管理扩展在 P admin |
| Admin 用户/团队/封禁/Billing/Promotion/CMS/SEO/通信/资源/配置/数据库 | A 的领域功能；RSC 初始读取和所有 Actions 一起换成契约 HTTP 供给 |
| `admin/cms/[collection]/_workspace`、相关 `_components` | A 的 CMS SPA 功能，剥离 Next 与生成 Action 直接依赖；保留 query/history/dirty/warning 语义 |
| `admin/cms/[collection]/[[...workspace]]/page.tsx` | 迁移期保留薄 host adapter；完成整 Admin 后并入最终 catch-all |
| `admin/database/query/route.ts` | 过渡 host 专用协议桥，最终由可组合 server 接入同一 Studio 协议；不改变响应约定 |
| 产品新增业务 UI 与 Admin 功能 | P client/admin 的 `features/`；有多个兼容消费者后才提升为共享功能 |
| `app/.well-known`、`agent-skills`、`docs`、`feed.xml`、`llms.txt`、`markdown`、sitemap/robots | P host 的薄框架入口，调用共享内容/SEO/协议能力；非本地化段声明和发现内容保持一致 |
| `src/app/globals.css`、图标、OG/metadata 入口 | 全局主题输入/品牌资源归 P，视觉协议在 UI，框架/惰性渲染适配在 V |
| `src/design-system` 中纯视觉/编辑器原语与 stories | `packages/ui`，stories 随组件；实际 CMS/API 功能不能因此混入基础包 |

## 7. Schema、常量、工具和 i18n 的细分

| 当前来源 | 推荐拥有者/判定 |
| --- | --- |
| `schemas/identity`、`billing`、`cms`、`communications`、`content`、`promotion`、`seo`、`database` | 对应领域的纯输入/输出声明；数据库输入归 diagnostics |
| `schemas/api` | 对应操作的 wire schema；HTTP 映射仍由协议边界拥有 |
| `schemas/fields.ts`、`lib/validation*` | S 的纯 validation 子入口，允许浏览器消费，不导入 service/provider |
| `schemas/{action-metadata,analytics-context,feature-override,system-action}*` | 对应 Action 适配、Analytics/configuration/diagnostics 的拥有者 |
| `schemas/setup-*` | T/setup，与业务浏览器 bundle 隔离 |
| `schemas/bounded-strings.test.ts` | 共享契约检查，扩展为发现全部应用和共享包的真实输入；不能只扫旧 src 后误报全通过 |
| `constants/{plans,addons}*` | 按现有商业目录/兼容 DTO 实际关系拆为 P 商业数据和 Billing 纯 selector；不创造另一份套餐真源 |
| `constants/{roles,team-roles,admin-identity,password,retention,oauth,stripe-webhook-events}*` | 对应领域 policy/跨域稳定词汇，产品可变值通过声明提供 |
| `constants/workspaces.ts` | 工作区模式是 P/config 输入；纯规则仍归模块 |
| `constants/{logo*,og-image,images,seo,agent-clients,public-site}*` | 产品身份/路由目录在 P，通用渲染/协议规则留相应包 |
| `constants/{cms-*,database-explorer,markdown-directives}*` | CMS/diagnostics/content 拥有者；视觉数据与纯业务协议分开 |
| `constants/cache/` | 运行时与平台缓存的独立叶子；保持 Worker/Vite/Node 可分别按需读取 |
| `utils/auth*`、session/user/team/kv-credential 等 | 领域身份/工作区 + 平台存储 + V 的 Next 请求桥；不能整目录进入浏览器包 |
| `utils/cache*`、data-cache/request-read-scope、trace、cloudflare-context | F/runtime 的环境能力，按热路径保留独立入口 |
| `utils/root-metadata`、i18n metadata/URL、router-refresh-loader、page-action-result | V 的框架适配；纯 URL/投影规则仍可共享 |
| `utils/async`、escape/hash/number/text 等纯工具 | 最窄共享拥有者；有领域含义的 selector 继续归领域 |
| `lib/{blog-*,highlight-code,lowlight,tiptap-base-extensions,stripe,cloudflare-api,action-error,contract-error,utils}*` | 分别归 content、UI/editor、Billing/provider、F、S/errors 或纯工具；相邻测试随迁 |
| `i18n/config.ts` 的 locale 选择 | P/config/locales；共享运行时不导入 starter 的 closed union |
| `i18n/{client,translator,message-functions,route-locale-context,provider,localized-pathname,locale-prefix,routing}` | 纯/React 通用能力进 i18n，cookie writer 与 Next middleware 依环境分开 |
| `i18n/{server,navigation,locale-actions}` 等 Next 依赖 | V/i18n；SPA 使用自己的 router 和纯 locale helper |
| `i18n/messages` | 基座功能文案随拥有者；产品文案在 P；每启用语言完整，命名冲突默认失败，允许覆盖必须显式 |
| `i18n/generated`、catalog loaders、全局类型扩展 | 为产品组合再生成；共享包自有描述符保持稳定，不让最后生成的应用覆盖另一应用类型 |

## 8. 根配置和开发交付工具

| 当前文件/工具 | 目标与修改重点 |
| --- | --- |
| 根 `package.json`、pnpm workspace/lock | 根仅工程编排与锁；apps/packages/tools 的真实 manifests 被发现；依赖由实际消费者声明 |
| `vite.config.ts`、`next.config.ts` | P host 配置调用 T/V/F preset；双 SPA 各有普通 React/Vite 配置，不加载 Worker/RSC 插件 |
| `wrangler.jsonc`、`worker-entrypoint.ts` | P host；通用事件接入复用 F，平台分流/可信头仍在最终 Worker 入口 |
| `drizzle.config.ts` | P/db 的工具入口，显式 schema、历史、选中本地数据库/远端目标 |
| `worker-configuration.d.ts` | 从选中应用 Wrangler 重新 typegen；不手改，不把不同全局 Env 合并 |
| `next-env.d.ts`、`virtual-modules.d.ts`、`tsconfig.json` | 框架生成类型在 host；维护的虚拟协议在 V/host；各环境 TS project 使用真实包 exports |
| `components.json` | 指向 UI 原语拥有者；应用可配自身生成目标，禁止生成重复基础组件 |
| `.oxlintrc*`、Stylelint、Fallow、`.editorconfig`、现有 `.eslintrc` | 共享政策保留根入口，按实际包配置解析；更新 src-only 路径与生成排除，不凭 unused 删工具发现入口 |
| `vitest.*.config.ts` | 根共享项目/监督入口 + 包与应用目标；真实 D1/browser/Storybook fixture 与 cwd/alias 同步 |
| `scripts/generate-{openapi,server-actions,api-clients}*` | T/codegen；应用纯契约输入、合法包入口、源/发布输出和缓存均按 target 参数化 |
| `scripts/{build,pack}-api-clients*` | T/codegen 的编译打包支持；保留 staging/失败恢复和内部包私有标记 |
| `scripts/i18n/` | T/i18n；消费模块+应用资源，独立生成目录与 watch 范围 |
| `scripts/billing-catalog/`、`billing-bindings-check*` | T 的 Billing 发布检查；先接通旧路径基线，不可按文件缺失降级为 initial_release |
| `scripts/database/`、`get-db-*`、`get-kv-id*` | T/database/target；不能取第一项资源/第一份 sqlite 代替明确目标 |
| `scripts/setup/` | 可复用计划/执行 T/setup；可视化宿主到 `tools/setup/`；计划带 app 身份和输入路径 |
| `scripts/promotion/`、Stripe sandbox/验收脚本 | 供应商协议测试工具共享，产品业务 fixture/凭据选择在 P；保留真供应商验证入口 |
| `scripts/checks/`、`tools/lint/`、accessibility、check-performance | T/checks/lint 等实现 + 根监督入口；路径变化不能绕过队列/治理规则 |
| logo/Swagger/email preview/SEO/telemetry/metrics 编排 | 生成机制共享，应用资源、模板输入和报告输出显式选择 |
| `tools/{openapi-document,content,site-build-config,wrangler-config,external-resource-metadata,browser-asset-cache,vinext-cache-config,vite-bundle-analyzer}` 等 | T/build 及相应 V/F adapter；参数统一，不混用脚本固定根与 cwd env |
| `tools/design-system` | UI 拥有者的组件资源/指导生成；不要让工具反向固定导入 P |
| `tools/design-system-workbench` | 独立工作台，消费 UI exports/主题，离线输出和失败保留语义不变 |
| `tools/inspection` | 共享 Vite 接入可在 T；真实工具/服务边界保持，按 app+surface 分 socket/origin/source root；生产返回空插件 |
| `tools/trace-performance`、`metrics-report` | 独立工具，报告带 app/部署身份 |
| `tools/tsrs-tsdk` | 保留编辑器桥与真实编译器入口，更新工作区项目发现 |
| `.env.example`、START-HERE、根 README/AGENTS、LICENSE、`.gitignore` | 根面向基座/工作区；各 app 有自己的输入说明/入口；许可和本机状态排除仍在根 |

## 9. 执行时如何使用本表

先选择一个完整结果切片，按本表确认拥有者，再列具体文件搬迁和 import/动态 import/资源/生成/测试更新；使用项目支持的移动工具并核对解析结果。本次用户明确授权先批量搬迁、后分域修复；所有未完成边界仍需明确修复，不用 forwarding 文件掩盖。

生成文件先改原生输入和工具目标再生成；业务配置先拆产品事实和共享规则；历史迁移/商业版本/DO history 原样继承。维护文档链接随新 owner 更新，固定历史证据保持其捕获语义。旧根 `src/` 已由精确映射迁出；当前任务负责接通新目录发现、契约和所有真实消费者，并由集中验收确认覆盖。

源码证据与限制见[客户端分析](../../../.controller/application-composition/tasks/client-admin-analysis.md)及[运行时工具链分析](../../../.controller/application-composition/tasks/runtime-toolchain-analysis.md)。
