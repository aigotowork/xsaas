---
schema: document
description: 同步原子发布的站内通知、个人收件状态与服务契约
---

# 站内通知

> [文档地图](../README.md) · [领域入口](README.md)

落实[场景 C5/C6](./README.md#场景与验收边界)与反馈 C4。2026-11-01 已交付**同步、一次 D1 batch 发布通知及全部个人收件关系**；取代旧规划的 accepted 待办、通知专用 Queue、恢复扫描、取消/重试/撤回后台。原生服务、AntD后台、个人收件箱与本地冻结候选验收已完成，证据见通知 implementation/core/surface 任务；远端生产未验证，不代表晚到新root/18788界面已验收。

## 责任与接收范围

Notification 保存一份不可变内容、类别、来源及接收范围；NotificationReceipt 保存 `(notificationId,userId)` 唯一的个人收件关系和 nullable readAt。类别是 system/account/team，与接收范围分开。发布成功、用户已读、反馈已处理、邮件送达分别是独立事实。通知不依赖 Email 配置、Cloudflare 发信或用户回复会话。

| 范围 | 原子发布时的接收资格 |
| --- | --- |
| user | 指定 userId 存在且未封禁；不要求有邮箱或已验证邮箱 |
| team | 现有 team 的有效成员关联未封禁账号；shared team 用现有活性规则，personal team 只允许有效的永久 owner，不纳入异常外来成员 |
| all-users | 所有存在且未封禁账号；包括管理员和未验证邮箱账号，不按角色、套餐、当前工作区筛选 |

team 就是现有 team，使用稳定主键，不新增 group、受众实体、自定义角色人群或筛选器。邀请中的邮箱不是账号。复用 `packages/saas-server/src/composition/teams/membership.ts` / workspace-policy 的成员与个人 owner 语义；预览/实际发布必须引用同一候选规则。角色仅保留既有授权用途，不能成为受众筛选。

管理员入口在服务端推导身份，Web 校验 session 并复查当前 live admin，机器用既有 adminOperation + admin:read/write。普通用户、team owner、team key 无任意发布权。可信业务处理器只发布其持久化事件所授权的 user/team，不接受浏览器自报 actor/admin/source。反馈只用原提交 session 的可靠 userId；外填邮箱/From/姓名均不能推导用户身份，不新增人工账号关联。

用户只读/标记自己的 receipt，userId 来自可信 session/personal principal，不由参数指定。团队通知只写全体候选成员可知的非敏感摘要；离队后保留个人收件事实，业务目标仍实时鉴权。新注册/入队只在原子发布之前符合条件时被选中，成功后永不补发；改名、离队、角色变化、封禁再解封均不重拍旧名单。

## 内容、语言与安全链接

| 输入 | 上限与规则 |
| --- | --- |
| title/body | 各变体 title 1–160、body 1–8,000 字符；纯文本、统一换行/trim、禁止危险控制字符，渲染转义 |
| variants | 不超过 LOCALES.length，locale 唯一且属于 LOCALES；包含 sourceLocale 完整 title/body；总 UTF-8 ≤64 KiB |
| 标识/requestKey | 复用 ID_MAX_LENGTH（255）；namespace 服务端固定，≤64 |
| target | 可选未本地化的业务 pathname，≤1,024；无 origin/query/fragment/returnTo。反馈联系禁止 target |
| requestedAt | 同一持久化联系/事件的原始 UTC 时间，重试不刷新；首次受理窗口 24 小时 |
| expiresAt | 显式未来 UTC 时间，最长接受后 180 天；缺省首次发布计算 180 天，重试不延长 |
| 列表 | limit 默认 20/最大100，cursor ≤512；keyset 分页，不使用无限数组 |

管理员提供 sourceLocale 和变体，缺译不自动生成；业务模板适配器在发布前用 getTranslator 渲染有界参数并传入文本。存储历史文本快照，读时按页面 locale 选已有变体，无则回退 sourceLocale；改 catalog/用户偏好不改历史正文，用户原创内容不自动翻译。产品界面与错误使用各 locale 文案，机器 code/source 不翻译。

target 解析/规范化后命中业务目的地白名单；禁止协议、`//`、反斜线、编码穿越、locale 前缀、admin/auth/token/API/MCP/反馈详情路径。复用已有安全跳转再缩小目的地；用 localizedPathname 与本地化 Link 渲染，不写 locale cookie。目标无权限/删除由业务页处理，不能靠链接权限补救泄露的敏感正文。

## 同步原子边界、容量与未知结果

```mermaid
sequenceDiagram
    participant Caller as 管理员或反馈
    participant Service as 通知服务
    participant D1 as D1
    Caller->>Service: 稳定namespace/key/时间及命令
    Service->>D1: 主库按键查询
    alt 已发布
        D1-->>Service: 原命令与收件结果
        Service-->>Caller: 同输入原结果，异输入冲突
    else 首次发布
        Service->>D1: 一个batch：通知+INSERT SELECT收件+完成
        D1-->>Service: 整体提交或整体回滚
        Service-->>Caller: completed或明确拒绝/结果待确认
    end
```

1. 授权、结构校验、规范化；按固定 namespace/requestKey 使用 `getDB()` 主库一致查询。同键同命令直接返回原结果，异命令冲突，不重新枚举账号。
2. 无旧记录时校验 requestedAt 的 24h 首次窗口、期限/资格/技术容量。容量与资格必须在发布 batch 内复核，不能把先前 preview/count 当写入保证。
3. 一个 D1 batch 完成新 notification、`INSERT ... SELECT` 全体合格 receipt、实际 recipientCount/publishedAt。当前[存储实现](../../packages/saas-server/src/modules/notifications/repository/client.ts)使用 Drizzle 常规 values 生成 runtime 默认 ID，以标量子查询/CASE 向现有 NOT NULL 列写 null 来把资格、容量或完成计数不一致转为真实 SQL 失败，由 D1 回滚全批。namespace/key 唯一冲突只忽略重复插入；receipt/完成语句仅匹配同键且 publishedAt 为空的新行，已有完成行不能再次物化。内部未完成值只存在于未提交 batch，不形成持久状态；拒绝无通知或部分 receipt 残留。若未来改为零行 guard，后续语句也必须零写入，不能声称零行会自行触发回滚。不接受调用方指定 ID，也不改写 Drizzle 编译 SQL 来生成它。
4. 返回的 Publication 只有 completed；被拒绝的首次命令没有 durable 通知记录。已存在的命令先于首次时间条件比较，因此保留期内原通知过期后也可按键查回。

原子 batch 使接收集合固定在此次执行边界；不声称浏览器点击/预览的历史快照。没有随机ID/秒级createdAt截止分页，不增加 JSON 名单、游标分发或每人任务。合法空 team/all-users 可发布人数0，指定 user 不可用明确拒绝。

技术容量由[原生规则](../../packages/saas-server/src/modules/notifications/rules.ts)的 NOTIFICATION_RECIPIENT_LIMIT 定义，当前为1,000；真实workerd D1已验证1,000完整发布及1,001整体拒绝，本地验证不作为远端性能承诺。超过保护上限整体拒绝，不截取“前N人”冒充全部用户。SQL/网络异常可能导致响应丢失；不能把异常都称为未发布。先主库按原键查回，同命令原键重试依 unique/atomic 保证不重复；查询故障保留未知结果，不用副本 null 触发新操作。没有自动队列重试或后台取消/重发按钮；尚未提交可以原键继续，已提交只能查回。

## 幂等、时间窗口与保留

幂等身份是服务端固定 sourceNamespace + 稳定 requestKey。规范化命令比较包含 requestedAt、范围、类别、内容变体、target、来源关联和显式 expiresAt；服务端初次生成的 publishedAt、默认 expiresAt 不属于重复输入。不存第二份正文/hash 清单来推断重复；从持久化输入事实构造同一规范化投影即可。

已有键先比较返回；只有无旧记录时允许 `requestedAt <= serverNow <= requestedAt+24h` 首次插入，该条件在原子写中也成立。反馈 requestedAt 永远 contact.createdAt，requestKey=contactId。响应丢失、目标后来清理、旧 contact 只剩 unconfirmed 时，窗外无记录必须报 notification_request_expired，不能更新时间或自动换键。需要再次联系必须明确新 contact 并提示可能曾联系过。

expiresAt 是个人读取的硬边界，不因物理清理延迟而延长。完整发布/命令保留至少至 `max(expiresAt,publishedAt+30天,requestedAt+24h)`；收件行先于通知父行有界清理，复用现有 retention 能力，不新增通知工作队列。清理后原键查询 null 不区分从未发布与已清理，24h 阻止旧请求复活。若保留清理尚未接线，须明确剩余接入，不声称旧记录已经回收。

新 receipt.userId 显式 ON DELETE CASCADE；当前模板无账号擦除入口，不新增删除账号功能。未来擦除 owner 处理其它依赖，通知仅保证自己的 receipt 清理和旧请求不复活。通知不提供编辑/删除/撤回/取消/重试管理功能。

## 服务契约

<a id="service-contracts"></a>

类型已落入[原生契约](../../packages/saas-server/src/modules/notifications/contracts.ts)：NotificationContent、NotificationRecipients、Publication、UserNotificationCommand、NotificationPublisher 及个人/后台 DTO。[公开入口](../../packages/saas-server/src/modules/notifications/index.ts)导出服务工厂、能力契约和适配器构造方法；[应用组装](../../packages/saas-server/src/composition/communications/notifications.ts)在请求/任务作用域创建服务；Feedback 通过注入的 NotificationPublisher 消费发布能力；[有界schema](../../packages/saas-server/src/modules/communications/schemas/notification.schema.ts)由表面和服务共用。下表描述用途与权限，精确字段以源码为准；真实D1与用户路径验收仍在实施任务，不把源码存在当作已验证功能。

| 契约 | 请求/返回及授权 |
| --- | --- |
| NotificationContent | sourceLocale、variants（locale/title/body）、可选安全 target；反馈 Omit target |
| Publication | notificationId、status=completed、publishedAt、expiresAt、recipientCount。无 accepted/rejected durable 状态或 retryAllowed |
| NotificationPublisher.publishUserNotification | requestKey、requestedAt、userId、category、content、可选 expiresAt 与后台 feedbackContext；同步返回 Publication。绑定 feedback-contact，category=account，必须 feedbackId/contactId，不允许 target |
| NotificationPublisher.getNotificationByRequest | 固定 namespace 下 requestKey → Publication/null，主库一致读；不跨来源探测 |
| sendNotificationForAdmin | requestKey/requestedAt、recipients(user/team/all-users)、category/content/可选expiresAt → Publication；真实管理员 |
| previewNotificationRecipients | recipients → observedAt、eligibleCount、countIsLowerBound、capacityExceeded；同候选规则，上限+1，估计而非锁名单 |
| listNotificationsForAdmin / inspectNotificationForAdmin | 有界keyset列表/按ID详情。后台详情含内容、范围、来源、操作者及请求时间；不输出成员逐人阅读率 |
| findNotificationForAdmin | admin namespace 的 requestKey → Publication/null，用于超时查回 |
| listMyNotifications | locale、limit/cursor/unreadOnly → 本人的内容/安全目标、publishedAt/readAt/expiresAt 与 nextCursor |
| countMyUnreadNotifications | 当前可见且readAt为空的准确数量，不存冗余用户计数 |
| markMyNotificationRead | notificationId → 该用户第一次readAt，重复幂等；owner从session推导 |
| cleanupExpiredNotifications | 既有maintenance内部调用，单pass先清≤1,000过保留期receipt，再清≤100无receipt父行；返回两类删除数，无独立发布队列 |

用户可见性唯一规则：自己的 receipt、notification 已发布且未过期。按 `(publishedAt DESC,notificationId DESC)` keyset 分页，后台与个人列表共用[Repo 的 getNotificationPageSql](../../packages/saas-server/src/modules/notifications/repository/client.ts)定义边界及排序；cursor绑定owner/筛选，改变筛选回第一页。list不隐式已读；显式打开/点击阅读动作写readAt；跳转失败不回滚已读。别人的ID、不存在、过期统一 notification_not_found。无read-all/mark-unread/回复接口。

反馈先持久化 contactId/原session用户/渠道/requestedAt，再调用单用户publisher，正文归通知。调用前崩溃且正文从未保存时不能声称自动恢复；无受理证据且仍在窗口内时，管理员才可将本次正文交原键裁决。调用后结果丢失按键查回；Publication存在或contact已有受理关联时，反馈只返回/修复原receipt，不再发布或比较此次新正文，并以replayed明确本次内容未提交。通知目标域本身仍要求同键完整规范化命令一致；并发异内容冲突不变。目标已清理也不重建，新内容需要明确新contact。发布成功、已读、反馈new/handled分别独立，多渠道各记结果，不用总sent。

| 稳定错误 | 含义 |
| --- | --- |
| NOT_AUTHORIZED / FORBIDDEN | 复用现有认证授权；先鉴权再披露对象 |
| notification_invalid_input / notification_target_not_allowed | 有界输入或业务目标不合法 |
| notification_recipient_unavailable / notification_team_unavailable | 无可靠用户关联/账号不合格，或team不可用 |
| notification_idempotency_conflict | 同namespace/key不同规范化输入，不覆盖 |
| notification_request_expired | 无旧记录且首次窗口已过；不证明过去没有联系 |
| notification_snapshot_capacity_exceeded | 整体超技术保护，无部分发布 |
| notification_not_found | 对个人统一覆盖不存在/非本人/不可见 |
| notification_temporarily_unavailable | 数据库结果无法确认；原键主库查回，不自动换键 |

后台HTTP映射已与共享owner确认：输入/目标400、用户/team不可用及not_found404、幂等冲突409、首次窗口过期410、技术容量超限422、结果无法确认503；使用完整 notification_ 错误code。认证授权沿既有mapper，错误文案与机器码分开。

Web使用既有 actionClient/有界Valibot、RSC与请求cache，mutation不cache；产品路径为个人 `/notifications`、后台 `/admin/notifications`。后台按用户新偏好复用Ant Design的表格、表单、确认弹窗和结果反馈，使用统一admin provider的locale/theme/SSR；个人收件箱保留现有组件。已有用户详情链接 `/admin/notifications?userId=<编码后的用户ID>`，固定该user受众且服务仍实时校验账号资格；用户详情组合由整合owner负责，复用同一发布流程。首版不增加公共通知API/工具。后台机器adapter复用adminOperation/admin:read/write与同一服务，不新增scopes；共享注册/catalog由整合安排。

## 数据、工程与实施证据

只新增 notification、notification_receipt，定义已落[通知子schema](../../packages/saas-server/src/modules/notifications/storage/notification-schema.ts)。notification保留请求身份/时间、不可变命令事实与内容、范围、来源/操作者、publishedAt/expiresAt、recipientCount；无需状态机、revision、nextAttemptAt或错误重试计数。receipt只有notificationId/userId/createdAt/readAt，复合主键，不存isRead。namespace+requestKey唯一；两外键cascade，操作者FK set-null；已声明publishedAt/id、retainUntil/id、receipt user/readAt/notificationId索引。新增表无SQL默认值，复用runtime默认ID，不改现有user/team结构。共享集成人统一导出及生成一份迁移，本域不自行生成。

工程保持少量模块：contracts、service/rules/store、inbox、公开index及有界schema；不保留materialization worker或专用scheduler adapter。成员规则的小范围复用由通知主控协调；不要为本功能全局重构团队系统。迁移生成、schema聚合、retention共享接入、导航、catalog/API注册由整合协调，领域提供具体贡献，不自发生成迁移/修改共享配置。

实现由核心与表面两个完整单元交付。[真实D1测试](../../tests/integration/notifications.test.ts)于2026-11-01扩展至14场景通过，覆盖原子回滚、同/异输入并发、响应丢失查回、主库查询故障不视作null、容量边界、team预览后入队及发布后名单固定、24h/清理后旧键、成员parity、个人隔离/独立readAt/过期及keyset；跨180天保留期与同发布时间ID分页各有定向通过证据。规则/既有团队unit7项、有界输入6项、表面合同52项及AntD三locale SSR3项通过。

隔离冻结候选的[通知实际用户路径](../../apps/starter/tests/e2e/communications.test.ts)通过，含用户详情固定user入口→预览/发布/详情→本人收件/已读及他人不可见；反馈实际联系路径亦消费真实publisher通过。最终浅/暗硬加载观察在控件启用、CSS动画结束后通过，card/label/input对比为16.558/13.402且无错误，原中间态观察失败保留，无产品token补丁。日志、截图、候选范围与最终接收见[实施任务](../../.controller/communications/tasks/notifications-implementation.md)及其核心/表面任务。

共享候选lint/type/unit/Vinext/build与17选定浏览器场景有最终通过证据；fallow audit已执行但保留既有报告，未宣称通过。本地证据不证明远端Cloudflare、真实邮件送达或晚到新root/18788界面；通知本身不耦合发信，也未进行部署或生产迁移。

## 服务工厂与依赖边界

通知领域的能力及 Repo、身份、时钟依赖由 `packages/saas-server/src/modules/notifications/contracts.ts` 声明；共享值从 model/schema 推导，存储意图由 `packages/saas-server/src/modules/notifications/repository/contracts.ts` 唯一声明。`createNotificationService` 仅消费这些依赖；D1/session 具体实现由 `packages/saas-server/src/composition/communications/notifications.ts` 在请求或任务作用域组装。通知 oRPC handler 通过 typed context 消费 NotificationAdministration，由 `packages/saas-server/src/composition/admin.ts` 向 API App 注入按请求工厂；API/MCP 不再导入默认 App，Worker 持有一次初始化的应用实例；页面/action 直接消费组装后的能力，Worker 向 scheduler 注入惰性 cleanup。发布、个人收件箱、后台管理与维护仍属于一个模块，通过小接口限制消费者可见能力。Feedback 联系工厂接收 `NotificationPublisher`，不再导入固定实例。结构、使用示例与验证入口见[模块说明](../../packages/saas-server/src/modules/notifications/README.md)。原子发布、原键恢复、权限与保留期语义保持不变。
