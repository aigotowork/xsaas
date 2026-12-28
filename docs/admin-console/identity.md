---
schema: document
description: 客户身份、工作区和访问处理的页面组合、Block合同与实际支持
---

# 身份与访问处理

> [文档地图](../README.md) · [领域入口](README.md)

依据[主设计](README.md)、[工作区模型](../identity/workspaces.md)、[封禁与注册限制](../identity/suspension-and-blocklist.md)。执行状态归[Task](../../.controller/admin-console/tasks/identity.md)，共享壳只消费 [AdminPageProps](../../packages/saas-admin/src/features/_layouts/contracts.ts)。

## 对象与完整路径

用户是身份，工作区是资源/订阅租户。工作区类型复用 personalOwnerId 与既有 kind 判定，不按人数推测。注册限制只拒绝新账号，不封禁现有账号。

1. 用户集合按邮箱/封禁查询，URL保存筛选/page/pageSize；姓名/邮箱进入真实 userId 详情，携带本集合返回范围。
2. 详情先显示账号/访问状态、联系方式和时间；下方保留独立 Suspense 的访问处理与凭据/工作区读取，封禁影响不阻塞概览。
3. 访问处理展示原服务完整影响、历史、确认和结果；撤销凭据/移除共享成员使用原 action，成功刷新，失败保留输入与页面错误。
4. 工作区集合/详情区分个人/共享、所有者/成员；关联计费/用户传原始 ID。个人 owner/邀请/独立删除约束仍由服务保证。
5. 返回集合只接受受约束的本域 URL 范围，不接受外部 return URL。

## 页面与布局合同

| 页面 | AdminPage | 内容组合 | 状态与主动作 |
| --- | --- | --- | --- |
| `/admin` | list；标题/说明/面包屑 | UsersTable：查询栏 → 持久错误 → AntD Table → 真正 total 分页 | URL email/banned/page/pageSize；行内复制；无新增批量删除 |
| `/admin/users/[userId]` | detail；名称/状态/联系/返回 | 概览 Card+Descriptions；passkey事实；访问处理；工作区/凭据 | RSC授权/缓存读取；真实userId联系；独立异步Block |
| `/admin/teams` | list；工作区标题 | 类型/所有者/计划/人数/状态；原批量复制 | URL分页及原查询能力；无虚构搜索 |
| `/admin/teams/[teamId]` | detail；类型/名称/返回 | 概览、成员、邀请、API keys、计费 | rename RHF/Valibot/action；原取消订阅影响 |
| `/admin/blocked-emails` | list；注册限制说明/新增 | 范围说明、URL分页列表、单项删除 | 新规则预览现有匹配账号与用户查询链接，绝不自动封禁 |

AdminPage持有唯一页面标题、面包屑和外层间距。关联区用AntD Card/Table/Descriptions/Alert，移除AdminTableShell/AdminDetailSection依赖。用户概览实际空间合同在 `users/layouts/user-overview-layout.tsx`：identity/contact/account/passkeys四slot，窄屏依次排列、宽屏contact/account两列；简单纵向Space不另造壳。

## Block原生合同与状态归属

| Block | 输入/数据源 | 所有者与保证 |
| --- | --- | --- |
| UsersTable | getUsersAction → AdminUserPage；列从DTO推导 | URL筛选/分页；Table显示服务端页，错误有页面提示 |
| UserCredentialsSection | `{userId}` → getUserCredentials一次读取 | 同一读取返回工作区/keys/OAuth；子块不重复列同一store |
| UserApiKeys / UserConnectedApps | `{userId, apiKeys/apps}` | mutation+App.useApp；撤销确认/loading；失败不报成功 |
| UserTeams | `{userId, teams}` | 共享成员移除；个人owner投影判定保留，后端guard仍权威 |
| UserBanSection | `{userId}` → impact/events | 完整影响/历史/状态；内部理由不进通知；不重写生命周期 |
| Ban/Unban dialogs | 原Valibot input/output与RHF control | Modal只持open/确认；RHF持字段；失败不reset；结果留页面 |
| 工作区Blocks | 原admin teams projections/actions | 工作区子任务最小增加kind/personal owner投影、语义和证据 |
| 注册限制Blocks | 原blocked-email actions/schema | 访问子任务预览/新增/删除与保留反馈 |

共同AdminApiKeysLedger已有用户/工作区消费者，原props已由operations迁成AntD Table/Modal；OAuth列表消费同owner的 `api/admin-credential-scopes.tsx`，scope规则仍由summarizeApiScopes维护。无teamId的key显示“账号范围”，避免与个人工作区混淆。remove-team-member-control归identity工作区子任务；copy-actions-cell消费shell的useAdminCopy，relative-date-cell使用AntD Tooltip。

OAuth授权、浏览器会话和认证邮件的展开列用既有翻译分别标识权限、最近更新时间和认证证据，表头对辅助技术可读。认证证据折叠按钮保留稳定的翻译名称，以原生 `aria-expanded` 表达开合，装饰箭头不重复朗读状态。读取、授权、撤销和来源限制保持原合同。

## 反馈与验证

读取保留loading/empty/error，失败不伪装空集合。反馈来自AntD App上下文；高影响结果保留页面，提交错误不reset。新文案进入en/es/zh身份命名空间，UserDetail保留已有键。

实际支持：5个页面、对应工作区/凭据/成员/访问/注册限制Blocks已接入AdminPage与AntD；下表为代码支持与验证边界。访问目录为 `users/access/`，不保留旧路径reexport。没有改数据库schema或业务生命周期。

| 能力 | 当前实现与证据 |
| --- | --- |
| 用户查询→详情→处理→返回 | URL email/banned/page/pageSize，ProTable原生列设置，受约束返回链接；列设置由真实AntD Button触发并复用现有columns文案；原用户服务与范围往返2文件17例unit通过；联系入口保留真实userId |
| 工作区查询/详情 | personal/shared和真实owner投影；personal以持久关系为准，不由roster/人数推测；ProTable列设置使用AntD Button触发，当前页选择和原ID/slug/CSV复制保留；范围/CSV2文件12例unit通过 |
| 成员/邀请/计费 | 原liveness与个人owner/邀请/独立删除guard保持；移除确认仅成功关闭；rename/取消订阅保留RHF+Valibot+safe-action和影响；总控真实D1工作区投影12例已通过，个人约束/封禁集成文件在首次完整轮次通过 |
| 凭据 | 单次getUserCredentials供数据；用户/工作区复用operations账本和Scope disclosure；撤销成功刷新，失败留错误/确认，不将网络异常误报成功 |
| 封禁/解封 | RSC影响/历史+稳定UserAccessActions；完整后果/确认/通知选择；结果留页面并明确队列受理、无邮箱、幂等重复、订阅部分失败；1文件11例unit验证selector及三语文案 |
| 注册限制 | 原count/create/delete与真实分页；预览绑定pattern版本，编辑/关闭失效；新增回第一页/删除回有效页；新增不封禁，只有单项删除 |
| 统一与边界 | App上下文反馈+页面Alert；en/es/zh精确namespace更新；本域静态检索无旧UI依赖；resources共享文件未编辑，外部贡献保留 |

5个精确unit文件共40例通过，按本域三个切片分别定向运行。总控整合发现的一处注册限制表单JSX闭合已由原owner修复并发布READY，unit不能证明TSX编译通过。最新资源约束只允许本域精确文件unit；完整lint/typecheck/integration/Vinext/build/E2E/浏览器/fallow仍归总控串行，尚不作整体接受结论。待运行证据、ProTable选择器适配与残余共享父壳清理均已交[身份Task](../../.controller/admin-console/tasks/identity.md)。

真实D1接受补充（总控 #23921）：首次完整integration 67文件中66通过/1失败；唯一失败为新增kind/owner用例依赖无筛选第一页包含fixture。修复为唯一name范围查询、增加两ID和total=2断言后，工作区listing 12例与role-ban invariant 5例定向复验全部通过（17 passed，11.18s，`/tmp/xsaas-admin-console-integration-focused.log`）。生产规则未改；不将两轮证据写成一次完整全绿，不扩大为浏览器接受。

## 原生登录身份、浏览器会话与诊断

当前补全归 [Identity Administration Task](../../packages/saas-server/src/modules/identity/auth/.controller/identity-administration.md)。原生合同位于 `packages/saas-server/src/modules/account/administration/native-identity/contracts.ts`；required-dependency factory 位于同目录 `service.ts`，D1 投影位于 `store.ts`，应用组合位于 `packages/saas-server/src/composition/identity/native-identity.ts`。库不导入 application，不捕获全局用户。每次读取和撤销都先执行实时 cookie-admin 校验。

| 处理任务 | 信息层级与行为 |
| --- | --- |
| 判断账号能否访问 | 概览分别保留 emailVerified、首次验证时间和 bannedAt；封禁不改写“已验证”。登录方式区显示密码、Google、GitHub、配置中的 OIDC 名称及 Passkey 数量；已登记与渠道当前可用分开，停用/移除渠道仍显示已有链接。账号验证/封禁优先于方式登记。 |
| 判断浏览器访问 | `UserIdentitySection` 独立流式读取，`UserBrowserSessions` 每页最多 20 个未过期 D1 会话；创建时间和行 ID 倒序，带 IP、User-Agent、到期时间，展开查看会话刷新时间。首次读取或翻页失败显示错误并保留已有快照及其读取时间。 |
| 撤销会话 | 每行确认后以 `{userId, sessionId}` 删除 D1 对应行；sessionId 仅为数据库行句柄，认证所用 token 不进入响应。删除成功和“此前已不存在”分别反馈；失败保留确认与错误。成功后只重读本页；末条删除时回上一页。撤销当前操作者会话会导致后续读取要求重新登录。 |
| 追踪身份问题 | 本地折叠区展示两个独立来源：保留期内、关联有效用户同意的成功身份分析事实；按当前邮箱地址匹配的验证/恢复邮件元信息。两者各最多 20 条并标明截断。不会将缺少记录解释成失败或未发生。 |

方式摘要复用已读取的 Passkey 数量，只读取一次账号记录；SQL 仅投影密码是否存在，不读取密码散列或账号令牌。Passkey 详情本地折叠，避免把日常方式判断埋在设备事实之后。用户详情仍由现有 App Router 服务端页面与 Ant Design Blocks 组合，不引入新工作区路由。

诊断不是完整失败尝试审计。成功事件来自已有 analytics context/outbox；已撤销用户同意、已超过诊断或关联保留期的记录不展示。邮件当前按收件邮箱匹配，不能证明历史邮箱属于该账号；不展示正文、证明、存储键或收件人凭证。邮件 `acceptedAt` 是应用持久受理时间，`submission=accepted` 是传输服务受理，`delivery` 才是投递观测；本地模拟不发送邮件。创建/刷新/到期不是浏览器活动审计。

浏览器会话、用于登录的外部账号、对外 OAuth 授权和 API 密钥为四种对象。此撤销路径仅删除选中浏览器会话，不调用 OAuth、API Key、工作区或计费清理。封禁的全凭据撤销仍归既有封禁服务。

私有浏览器合同 `packages/saas-server/src/contracts/browser/admin-identity.ts` 声明有界读取和撤销；原生 `adminIdentityRouter` 接收 `{operation,nativeIdentity}`，统一生成的 Actions 使用应用 context factory。没有新增公共 API/MCP 操作。文案使用既有 UserDetail en/es/zh namespace。精确 unit/contract 和真实 D1 场景源码已绑定；执行、最终 native 图接入及浏览器接受状态以 Task 收据为准，不引用旧身份控制台接受结果推断本次通过。
