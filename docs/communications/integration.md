---
schema: document
description: 邮件、反馈、站内通知的跨领域编排、工程结构与实施验收
---

# 工程整合设计

> [文档地图](../README.md) · [领域入口](README.md)

本文件负责跨领域组合，产品范围和场景编号来自[设计入口](./README.md)。领域规则分别以[邮件](./email.md)、[反馈](./feedback.md)、[通知](./notifications.md)为准，精确类型与签名以各域已落地的原生声明为准；本文不复制完整类型。以下结构与服务已接线并完成隔离本地场景验收，实际证据及运行范围以[实施交付](../../.controller/communications/implementation.md)为准。

## 责任与工程边界

| 责任 | 源码归属 | 不应承担的工作 |
| --- | --- | --- |
| 邮件收发、投递记录、来信/回信关联 | `packages/saas-server/src/modules/email/` | 反馈的处理状态、通知已读状态 |
| 一次性反馈、后台处理、联系提交者 | `packages/saas-server/src/modules/feedback/` | 用户工单会话、SMTP/MIME 解析、直接改通知表 |
| 通知内容、接收人、收件/阅读 | `packages/saas-server/src/modules/notifications/` | 邮件发信 SDK、独立 group 管理、反馈处理状态 |
| 请求验证与 DTO | `src/schemas/`；机器表面沿用 `packages/saas-server/src/modules/api/schemas/` | 复制服务规则或另写领域决策 |
| 领域表及关联 | 按领域拆到 `src/db/*-schema.ts`，在现有 schema 入口注册 | 手写迁移、修改现有 user/team 以增加受众实体 |
| Cloudflare 收信与队列入口 | `apps/starter/host/worker-entrypoint.ts` 的薄 adapter；`packages/saas-server/src/modules/scheduler/` 的声明和分派 | 在 Worker 热路径静态导入整个邮件或通知依赖图 |
| 环境标量与运维诊断 | `apps/starter/config/`、既有 setup 元数据 | 每个领域再读一遍 raw env 或重建 flags |
| 后台鉴权与表面组合 | `packages/saas-server/src/modules/administration/` 的薄入口和既有 admin actions/API | 给客户端提供可信 actor 或通用鉴权绕过 |

每个领域先保留少量职责明确的 `contracts.ts`、`service.ts`、`store.ts`、纯规则模块和必要 adapter。只创建实际承担职责的文件；目录内超过十个文件时按入站、出站等真实子职责整理。不做每实体一个 repository、不做依赖注入容器、通用消息总线或多 provider 插件。

通知领域采用[接口、工厂与应用组装](../../packages/saas-server/src/modules/notifications/README.md)：核心服务显式接收存储、身份和时钟，D1/session 适配器由应用入口组装，Feedback 联系服务接收发布接口。页面/action 的命名操作是薄应用适配入口；不在业务核心查找全局服务，也不保存跨请求的通知实例。

原生声明和实际服务分别由[邮件入口](../../packages/saas-server/src/modules/email/index.ts)、[反馈入口](../../packages/saas-server/src/modules/feedback/index.ts)、[通知入口](../../packages/saas-server/src/modules/notifications/index.ts)汇出。类型声明和可调用服务均已落地；最终可用性以所属实施任务的真实验证为准。

```mermaid
flowchart TD
    Web[公共反馈页 / 个人通知页] --> Services[对应领域服务]
    Admin[后台页面 / actions / admin API] --> Guard[服务端身份与权限]
    Guard --> Services
    Feedback[反馈联系编排] --> EmailContract[邮件提供的契约]
    Feedback --> NotificationContract[通知提供的契约]
    Services --> Persistence[D1 持久化]
    EmailContract --> MailIO[Cloudflare 邮件 / R2 / 任务队列 adapter]
    NotificationContract --> Delivery[D1 同步原子发布 / 原键结果查询]
```

实线表示调用关系；反馈只能消费邮件和通知的公开能力，不能读写二者私有表。邮件与通知互不依赖。队列 adapter 消费领域提供的命令入口，不复制规则。

## 页面与用户任务

| 入口 | 主要任务 | 最小展示与动作 |
| --- | --- | --- |
| `/{locale}/feedback` | 一次性反馈 | 内容、可选联系邮箱、提交；成功后结束，无用户侧记录查询 |
| `/{locale}/notifications` | 阅读自己的通知 | 未读数量、列表、详情/关联链接、标记已读；没有回复流程 |
| `/{locale}/admin/feedback` | 处理收集信息 | 表单/API 来源筛选、未处理/已处理；查看、标记、邮件或通知联系；客服邮件保留独立收件入口 |
| `/{locale}/admin/mail` | 管理客服邮件与人工发信 | 收件、发件、往来、关联用户；回复与给指定用户写信；投递状态和 Cloudflare 详情入口 |
| `/{locale}/admin/notifications` | 发布和检查站内通知 | 类别、内容、指定用户/team/全部用户、接收范围预览、发布、结果；不出现 group 管理 |
| 既有用户详情 | 联系具体用户 | 发邮件、发站内通知，复用同一命令与收件人校验 |
| `/{locale}/admin/mail/operations`、既有 jobs/config | 运维 | 任务积压、失败、配置诊断；链接 Cloudflare 详细活动日志 |

路径使用项目既有默认语言省略前缀规则，表中 `/{locale}` 只是语义表示，实际调用 `localizedPathname`、i18n navigation。公共反馈页已加入 `STATIC_PUBLIC_ROUTES`，驱动 sitemap/llms 发现。匿名提交机器入口为 `POST /api/feedback`，复用表单提交服务、保留非本地化 segment 检查；不改变 `/api/v1` 的 bearer middleware。

后台导航提供邮件、反馈和通知三个入口，用户详情提供固定用户的邮件/通知联系入口；邮件详情是正文与往来的唯一查看来源。路由 entry 做鉴权和组合，领域读取使用 RSC；表单、写信编辑和已读交互使用客户端组件。列表筛选/页码用 URL，提交草稿留在对应交互组件。

用户在实施中明确后台采用 Ant Design。三个通信后台复用其 Table/ProTable、Form、Select、Modal 等已有组件，直接消费原有服务与 safe-action/Valibot 校验，不为组件库另写业务层。主题、locale、React 19 补丁及 SSR 样式统一使用[AdminConsoleProvider](../../packages/saas-admin/src/features/_components/console/console-provider.tsx)，由 admin/layout 内容区单层挂载，Billing/Config 与通信子树不重复挂载；不引入全局 reset。公共反馈页、个人通知页和既有未迁移后台组件保留现有边界。

页面源码复用已有 route group：公共反馈位于 `apps/starter/host/src/app/[locale]/(marketing)/feedback/`；个人通知位于 `apps/starter/host/src/app/[locale]/(app)/notifications/`；三个后台入口位于 `apps/starter/host/src/app/[locale]/(app)/(admin)/admin/{feedback,mail,notifications}/`。公共 JSON 适配器位于 `packages/saas-server/src/runtime/http/routes/feedback.ts`；后台机器适配器分别位于 `packages/saas-server/src/runtime/http/admin/routes/{feedback,mail,notifications}.ts`，仍挂载现有 admin app。只有真正复用的后台交互才提取至原有 `_components`，不另建一套通信 UI 框架。

交互结果必须表达实际事实：反馈“已提交”；人工邮件“已提交发送”或“平台已接受”；同步通知“已发布”；邮件“结果待确认”有独立展示。不能用“发送成功”替代所有状态，也不能把队列空当作历史邮件丢失。失败保留草稿及稳定请求键，重新读取原结果后再决定是否重试。

## 入口到领域契约的映射

| 入口任务 | 唯一服务契约与调用方式 |
| --- | --- |
| 反馈表单 / `POST /api/feedback` | [反馈契约](./feedback.md#服务契约草案)的 `submitFeedback`；适配器负责可信 session、来源与载荷边界 |
| 后台反馈查询与处理 | 同一反馈契约的 `listFeedback`、`getFeedback`、`setFeedbackHandling`；不提供用户侧反馈查询 |
| 后台联系提交者 | `contactFeedbackSubmitter`、`getFeedbackContact`、`listFeedbackContacts`；一个联系对应一个渠道 |
| 客服收件与正文下载 | [邮件契约](./email.md#contracts)的 `listEmailConversations`、`getEmailConversation`、`getEmailMessage`、`openEmailContent` |
| 后台主动发信与回复 | `sendEmail`、`replyToEmail`；用 `findEmailRequest` 恢复受理事实，投递未知不自动另发 |
| 五类现有事务邮件生产者 | [内部受理契约](./email.md#transactional-contract)的 `submitTransactionalEmail`；复用现有 payload，有秘密的内容携不可变绝对过期时间，不要求管理员会话 |
| 全部出站发送日志 | `listEmailActivity`、`getEmailReceipt`、`getEmailAttempts`；五类事务邮件与客服发送共用元数据日志，认证正文不可浏览 |
| 发布与检查通知 | [通知契约](./notifications.md#service-contracts)的 `previewNotificationRecipients`、`sendNotificationForAdmin`、`listNotificationsForAdmin`、`inspectNotificationForAdmin`、`findNotificationForAdmin`；反馈使用仅限单用户的 publisher |
| 个人通知 | `listMyNotifications`、`countMyUnreadNotifications`、`markMyNotificationRead`；可信 session 绑定本人，首版使用 RSC/actions |
| 邮件运维 | `getEmailDiagnostics`、`retryEmailWork`；与既有任务、配置页面组合，不替代领域安全重试判断 |

后台 Web actions 与 admin API adapter 都调用这些入口。机器后台沿用 `adminOperation` 与既有两个 admin scopes，原生 route 声明 operationId、wire schema 并派生文档；后台命令不加入公开用户 API。本轮没有新增用户 bearer scopes 或公开通知 MCP 工具。附件/raw 返回流，仅走有鉴权的下载入口，不把二进制当 MCP 正文。

## 身份与授权

| 调用方 | 可用操作 | 可信身份来源 |
| --- | --- | --- |
| 匿名访客 | 提交反馈 | 无账号；输入邮箱仅是联系方式，不生成账号关联 |
| 已登录用户 | 提交反馈、读取/标记自己的通知 | 当前 session；不接受 body 指定归属 userId |
| 平台管理员 | 查看反馈/邮件、人工发信、发布通知 | 当前真实 admin 身份，服务端校验 |
| admin API/MCP | 同类后台操作 | 既有 `adminOperation`，读用 `admin:read`、写用 `admin:write`，每请求复查 admin；不新增一套 scope |
| 应用内部业务 | 按业务事实发布消息 | 服务端可信调用、稳定业务事件来源；不向公共 API 暴露“任意发给所有人”能力 |
| Cloudflare 入站/投递事件 | 接收和更新邮件事实 | Worker 平台调用和已配置事件源校验；不接受普通 HTTP JSON 冒充邮件事件 |

team 仅表示既有接收人选择关系，不自动授予 team 成员发通知或发邮件的权力。个人工作空间复用现有 team 租户：选择该 team 时遵循同一成员规则，不另造个人受众。team 受众与 bearer credential audience 是不同概念；既有 team key 不能凭选择该 team 获得平台广播能力。

## 跨领域事实与失败边界

### C1/C2：邮件收到与后台回复

Cloudflare `email()` adapter 读取原始流一次，经邮件领域持久化后才视为平台收件。异步解析/关联仅使用 durable ID；正文与附件不放进 Queue。后台人工回复发生在独立请求中，通过 Email Sending 发出，不能保留入站 `message` 实例以后调用即时 `reply()`。邮件头、回信地址及关联规则由邮件领域维护。

入站可匹配已验证账号邮箱形成后台关联，但外部来信地址不能变成登录授权。客服邮件允许在平台内查看正文，现有密码重置/验证等认证邮件不因此自动获得可浏览完整认证令牌的后台正文入口。每类邮件的正文保留与查询投影按邮件设计区分。

### C3/C4：提交反馈与联系提交者

提交先保存反馈事实，返回接受结果；不要求任何邮件或通知发送成功。后台标记已处理也是独立事实，不强制回复。管理员选择联系渠道时，反馈领域重新解析该反馈的可用邮箱/可靠用户关联，并以稳定联系请求标识调用目标领域。

反馈先保存联系意图及目标快照，以 `contactId` 为目标领域的受理键；创建时间作为不可变请求时间，重试不刷新。邮件和站内通知各自保存正文与接受结果，反馈只保存关联。目标返回丢失时先用原键做 primary 一致读取；已退役或超出首次受理窗口的旧联系不能作为新请求重发。调用前崩溃且目标尚未保存正文时，由管理员补写后沿用原键，不声称可以自动恢复尚不存在的正文。

联系记录关联各领域产生的 ID，不能把两次 I/O 放进 `Promise.all` 后用一个总 `sent` 字段掩盖部分成功。已知渠道受理或退役记录时只恢复原结果，返回 `replayed=true` 并明确本次内容未提交；反馈不为比较正文另存一份副本。回复/联系失败保持反馈完整；另一段内容应明确开始新联系。用户后续邮件归邮件往来，不生成用户侧反馈状态或回复端点。

### C5/C6：发布与阅读通知

通知领域拥有接收范围解析与物化规则，发布预览和实际发送使用同一规则来源。team/全部用户只是选择输入，不是新持久化受众实体。首版通过一个 D1 batch 内的集合写入，直接形成完整收件关系并完成发布；个人 `readAt` 分开保存，不增加 JSON 名单快照和第二轮分页展开。

实际接收人以首次成功物化时的集合为准，预览不预留接收人。原子物化后新注册或新入队成员不加入旧通知，离队后业务详情仍须实时授权。失败整批回滚或查询已提交结果，不能把跨请求扫描活表称为同一时刻的快照。首版容量由[唯一规则](../../packages/saas-server/src/modules/notifications/rules.ts)限制为 1,000 人，边界由[真实 D1 测试](../../tests/integration/notifications.test.ts)验证；超限整体停止，不静默截断。具体状态和恢复规则由通知设计拥有。

业务可以只请求站内通知或只请求邮件。反馈联系是当前明确的跨领域编排，不增加一个配置驱动的任意渠道路由引擎。支付等业务在后续自己的 post-commit 入口调用所需能力，不能让发通知失败回滚已经确认的支付事实。

## 配置、存储与平台接入

- 普通标量通过 `getServerConfig()`；复用现有 `email.from/fromName/replyTo`，不增加客服地址配置副本。客服回信地址 `EMAIL_REPLY_TO` 必须实际由 Routing 交给本 Worker，并启用 plus 地址规则；原本配置的外部邮箱不能据此视为平台收件箱。`EMAIL`、`SCHEDULER_QUEUE`、`D1_DB`、`R2_BUCKET` 保持直接的平台能力 binding。
- Cloudflare Email Sending 与 Routing 各自的 DNS/域名/规则配置不能互相替代；“有发信 binding”不等于“已有客服收信路由”。真实云资源配置是实施前置条件，不是设计证据。
- 邮件结构化记录使用 D1；原始 MIME 与附件复用 R2 的独立邮件前缀。当前 orphan sweep 在 [retention.ts](../../packages/saas-server/src/modules/maintenance/retention.ts) 仅扫描 `CMS_IMAGES_BASE_PATH/`，邮件不能存进 CMS 前缀，也不伪造 `cms_media` 行。邮件对象由自己的引用和保留规则回收。
- 保存跨对象时先形成可恢复的 durable 引用，再触发后台处理；D1 必须一起提交的事实使用一次 batch。R2/D1/Queue 不存在跨存储事务，具体失败继续点由领域定义，不能写“一个事务全部完成”。删除先保存合法业务状态，再做对象清理。
- 队列仅发送 type、实体 ID 和小字段；扩展既有 scheduler 分派。有序依赖与写入保持串行，独立读取才并行；大批展开遵守有界批量。
- 十张通信表由 Drizzle 生成在[唯一迁移](../../apps/starter/db/migrations/20261102215317_initial_better_auth/migration.sql)，完整 SQL/snapshot 已审阅，既有结构无变化。应用仍遵守[数据库规则](../data/migrations.md)，不手改迁移或强推表重建；当前只授权隔离本地数据库验证。
- 邮件投递结果可先用 Cloudflare 控制台排查；产品后台投递状态来自邮件领域的发送事实与投递事件。平台状态、独立业务处理状态、个人阅读状态不互相推导。

## 实施职责与依赖

| 实施单元 | 负责范围 | 可并行条件与完成边界 |
| --- | --- | --- |
| 邮件领域 | 原生契约、表、收发服务、R2 生命周期、投递事件、旧模板迁移 | 契约确定后与通知并行；须接通真实 adapter 和恢复路径 |
| 通知领域 | 原生契约、表、接收人规则、原子发布/阅读与恢复 | 不依赖邮件；使用现有 user/team；真实 D1 下证明幂等、容量与成员边界 |
| 反馈领域 | 提交、最小状态、来源关联、后台联系编排 | 纯提交可先行；联系能力等待邮件/通知原生契约，可先对其独立开发 |
| 用户/后台表面 | 反馈表单、通知入口、后台三种任务页面、admin routes/actions | 依赖可用的服务契约；最终验收需要真实服务而非仅 mock |
| 平台与配置接入 | 收信路由、发件地址、事件源、bindings 与 setup 状态 | 先做代码和诊断，真实账号/DNS/付费操作按届时明确授权处理 |
| 集成验收 | C1-C7、现有五类邮件回归、locale/权限/运维说明 | 原生模块与页面真实连接后关闭；不能凭各模块单测结束 |

这是当前实施的责任边界。局部源码、单份 additive 通信迁移及隔离本地验收已授权；真实云资源、DNS、真实外发与部署仍需明确目标及授权。列出路径不代表功能已经实现或核验。

## 领域主控与共享接入

用户确认保留现有三位领域负责人；当前责任和子 Agent 启动约束以[主控分工](../../.controller/communications/owners.md)为准。原方案与[设计准备交付](../../.controller/communications/planning.md)已完成，当前由领域主控及已启动的非 headless 开发者推进。共享 schema、单份迁移、注册与导航由[共享接入任务](../../.controller/communications/tasks/shared-implementation.md)的实际执行人负责。

| 共享接入面 | 责任与写入安排 | 后续验收条件 |
| --- | --- | --- |
| 新表及 `apps/starter/db/schema.ts` 聚合、最终迁移 | 各领域主控拥有本域表的设计与子 schema；整合主控指定一个当次 schema 集成人，接收三域贡献后统一聚合、生成一份迁移 | 本域引用/删除/唯一键一致；完整 SQL 和 snapshot 审阅，无隐式表重建；不允许三个子 Agent 各生成一次迁移 |
| Worker `email()`、邮件平台事件 | 邮件主控提供薄 adapter，局部实现归邮件；与已有 Worker 入口的其它改动按短期写入窗口协调 | 动态加载保持 HTTP 热路径边界；C1/C2/C7 的真实服务连接和故障恢复 |
| scheduler jobs/dispatch/cron | 邮件拥有本域 handler/待办恢复，主控直接提交具体注册贡献，与整合协调同区块写入；通知同步发布，不接队列 | 邮件 unknown 不被通用重试重发；丢唤醒可从 durable 事实恢复；通知按原键查询已完成结果 |
| config、setup、`apps/starter/host/.env.example`、bindings 类型 | 邮件主控提出邮件所需的最小标量/诊断贡献；整合与现有 config owner 协调写入者，沿用统一定义和生成器 | Sending/Routing 就绪分开；缺失与未核验如实展示；不能手改 Worker 生成类型 |
| 公共提交路由与用户入口 | 反馈主控负责 `/feedback`、`POST /api/feedback` 完整路径；通知主控负责 `/notifications` 和个人菜单入口 | 匿名与 bearer 边界；可信 session；个人通知隔离；所有 locale 的产品文案 |
| 后台页面、admin API 和导航/catalog | 三域负责自己的页面/actions/API 声明及文案；整合负责一次性通信导航归类、共享注册和 catalog 同区块写入顺序 | 同服务规则、现有 admin scopes；无重复工作台/权限旁路；source 关联限后台可见 |
| 全仓验证与预览资源 | 领域子 Agent 负责必要的局部验证；整合在真正接线后指定一个集成验收执行人和隔离环境，复用已有通过证据 | C1-C7、五类邮件回归及根指南适用检查；不并发覆盖 dist、D1 或用户现有预览 |

共享文件协调只解决同一区块的写入冲突；领域主控自行决定域内实现和正式接口导出，无需逐次返回总控审批。实际执行人、当前窗口及证据留在实施任务，本文不维护第二份运行身份和进度表。

契约可用先释放并行开发条件，真实能力可用再释放验收条件：邮件与通知可各自独立，反馈提交无需等二者；反馈联系可消费稳定接口设计，最终 C4 必须与两个真实领域连接。页面可以基于契约推进，最终完成不能由纯 mock 或未连接按钮证明。各域实际任务和完成条件留在[实施交付](../../.controller/communications/implementation.md)，本文件不维护第二份包状态。

数据结构贡献在功能完成之前交给 schema 集成人，收齐三域最终表定义后生成并检查一份通信迁移，再释放真实 D1 验收；不能要求功能先通过数据库验收才允许提供 schema。C4 通知路径的适配开发只需原生 publisher 可用，最终用户可达的验收还需通知发布能力与个人收件入口。以上依赖不要求现有五类邮件迁移或全部云配置先完成。

## 验收设计

| 场景 | 最小有意义证据 | 不能替代它的证据 |
| --- | --- | --- |
| C1 | MIME fixture → 实际入站 adapter → D1/R2 → 后台读取；重复/故障注入 | 只有 MIME parser 单测或仅截图 |
| C2 | 保存发信请求 → 假 provider 明确结果/未知结果 → 真实队列恢复；人工邮件往来 | API 返回成功不能证明真实邮件送达 |
| C3 | 匿名与登录表单/API、同请求重复、空邮箱、伪造归属、限流/验证码分支 | 只验证 schema 不能证明后台能看见 |
| C4 | 真实反馈 → 目标渠道 durable 接受 → 联系记录回读；缺联系信息/部分失败 | 两个孤立 mock 调用不能证明编排恢复 |
| C5 | 真实 D1 用户/team 集合、预览/发布规则、成员变动、集合写入回滚、响应丢失与恢复、容量超限 | 不能用当前小名单推断任意规模精确快照 |
| C6 | 两个用户独立读取/标记、越权拒绝、未读数、locale、无关联链接的消息 | 通知存在不等于每个接收人可读 |
| C7 | 配置缺失/错误/本地模拟、失败结果、日志跳转；受限投影 | 已配置不能证明云域名启用或成功投递 |

运行源码改动按根指南执行 lint/typecheck/unit；Worker、路由、绑定与表面接入增加 Vinext、integration、E2E 和最终 fallow audit。全仓运行使用隔离候选、独立缓存与新端口，不覆盖既有预览及其数据。真实收发验收须使用受控邮箱和明确目标环境，分别记录入站、平台接受、对端服务器接收；本地测试不能证明真实云端送达或用户已阅读。

## 本地验收结果

2026-11-01，冻结候选已完成类型、lint、适用单元/真实存储测试、Vinext 兼容检查与实际构建；选定的 15 项业务浏览器场景和两项主题/筛选观察均有通过证据。包含 C1-C7、反馈历史原键恢复、用户通知隔离与首读、原有注册/验证/重置/邀请流程。主题观察先前误测 disabled→enabled 的样式过渡，已等待实际可操作及动画结束再确认浅/暗色；原失败日志保留，不声称首轮全过。

`fallow audit` 已执行且 exit1，保留既有及候选基线的 deadcode、复杂度、重复和 diff-risk 报告；通信无未使用导出/依赖，已修正本次发现的通知分页规则重复。完整结果、原日志路径和基线隔离说明见[整合验收记录](../../.controller/communications/tasks/implementation-integration.md)。本次没有部署、真实外发、DNS/Cloudflare 资源操作，也没有把后续共享根 UI 变更算入该冻结候选的通过范围。
