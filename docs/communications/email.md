---
schema: document
description: Cloudflare 邮件入站、后台往来、发送事实与恢复的当前领域模型
---

# 邮件领域

> [文档地图](../README.md) · [领域入口](README.md)

本域已进入[实际实施](../../.controller/communications/tasks/email-implementation.md)，原生服务、D1/R2 持久化、Worker/Queue 接线和后台路径均已落盘。下文区分代码支持、本地验证和远端未核验；设计或本地模拟不代表线上送达。产品场景以[入口 C1/C2/C7](./README.md#场景与验收边界)为准，跨域组合归[工程整合](./integration.md)。

## 职责与实现边界

邮件拥有接收事实、发送意图、往来、私有内容、发送尝试和平台投递观察；反馈拥有“从反馈联系”的编排，通知拥有站内收件与阅读事实。邮件不创建反馈、工单、用户、team 或认证会话，不提供营销群发、多 provider 或邮箱管理框架。

| 职责 | 实际归属 |
| --- | --- |
| 标量与绑定 | `getServerConfig().email.{from,fromName,replyTo}`；绑定取 `cloudflare:workers`，复用既有 D1/R2/KV/SCHEDULER_QUEUE |
| 收发入口 | [Worker](../../apps/starter/host/worker-entrypoint.ts) 的 `email()` 在 `runWithDataCache` invocation 中动态加载；MIME parser 不进入 HTTP 热图 |
| 异步执行 | [scheduler](../../packages/saas-server/src/modules/scheduler/worker.ts) 的 email.parse/email.dispatch、原五分钟 cron、既有 retention pace；D1 是待办依据，Queue 只负责唤醒 |
| 业务调用 | [公开入口](../../packages/saas-server/src/modules/email/index.ts)、[真实出站服务](../../packages/saas-server/src/modules/email/outbound/service.ts)、[五类业务包装](../../packages/saas-server/src/modules/email/outbound/transactional.ts) |
| 后台 | `/admin/mail` 收件箱、`/[conversationId]` 往来、`/compose` 写信/回复、`/sent` 全部出站元数据、`/operations` 诊断与安全恢复；仅管理后台使用 Ant Design |
| 机器后台 | [adminMailRouter](../../packages/saas-server/src/runtime/http/admin/routes/mail.ts)，既有 admin:read/admin:write；没有公开 API、HTTP 入站 webhook 或公共 R2 邮件路径 |

`postal-mime` 4.2.0 是唯一 MIME parser。首版显示纯文本、下载完整 MIME/附件，不增加 HTML 编辑器、sanitizer、iframe 或 CID 展示；HTML-only 邮件保留原件并提示下载。

## 对象与地址

| 对象 | 身份、关系与不变量 |
| --- | --- |
| 客服邮箱 | 稳定 key `support`；基础收件/回复地址取 `email.replyTo`，From 取 `email.from`。管理员不能任意指定 From |
| Conversation | 一组往来，1:N messages；内部 ID 与随机 128-bit replyToken 分开，不是工单或用户会话 |
| Message | 一次入站事实或不可变出站意图；purpose=support/transactional 分开，单一外部主收件人，不隐式回复全部 To/Cc |
| Request | `(source.kind,source.id,requestKey)` 对应唯一原受理；originalMessageId/conversationId 在内容退役后仍可恢复 |
| Attempt | 一次已取得不可续领发送权的尝试；请求重放不新增发送权，unknown 不变成 pending |
| Attachment | 属于一条 message/已提交 parse generation 的 MIME part；文件名只作元数据，不决定 R2 路径 |
| DeliveryEvent | `(accountId,eventId)` 唯一的平台观察；provider ID 与 RFC Message-ID 分开，不表示用户阅读 |

地址使用现有 `emailString` 与 `normalizeEmail`；不擅自去掉 plus detail、点号或做供应商特例。SMTP envelope From 可为空，From/Reply-To/MID 都是外部数据。单一可解析 header From 仅在恰好匹配一个已验证应用邮箱时写 `matchedUserId`；未注册、未验证、歧义地址仍保存。该关联、plus token、DMARC 或邮件头都不授予应用账号身份。

指定用户的主动联系在首次受理时重新读取当前已验证邮箱并保存快照；幂等重放先比较原意图，不因用户换邮箱或失去验证状态而改目标。显式 external 收件人与用户资格是两个输入分支。

```mermaid
flowchart LR
  Routing[Cloudflare Routing] --> Worker[email invocation]
  Worker --> Raw[私有 R2 原件]
  Raw --> D1[D1 消息与持久待办]
  D1 --> Queue[既有 Scheduler Queue]
  Queue --> Parse[可重做 MIME 解析]
  Queue --> Claim[不可续领 send claim]
  Claim --> Sending[Cloudflare Sending]
  Admin[后台 / 反馈编排] --> Service[邮件公开服务]
  Service --> Raw
  Service --> D1
  Platform[可信平台 Queue 事件] --> D1
```

<a id="contracts"></a>
## 原生契约与受理语义

唯一原生 DTO 在 [contracts.ts](../../packages/saas-server/src/modules/email/contracts.ts)，能力接口与构造入口由 [index.ts](../../packages/saas-server/src/modules/email/index.ts) 导出，组装与边界见[模块说明](../../packages/saas-server/src/modules/email/README.md)。输入规则位于 [email.schema.ts](../../packages/saas-server/src/modules/communications/schemas/email.schema.ts)、[inbox schema](../../packages/saas-server/src/modules/communications/schemas/email-inbox.schema.ts)；重试命令与机器传输形状在 [admin API schema](../../packages/saas-server/src/modules/api/schemas/email.schema.ts)。本文不再复制 TypeScript 签名。

| 调用 | 作用与结果 |
| --- | --- |
| sendEmail / replyToEmail | 用同一不可变 command 持久受理主动联系或对已存来信回复；返回 created/replayed 与当前 receipt |
| findEmailRequest | primary 读取 found/retired/not-found；retired 仍含原 ID/时间，绝不重建邮件 |
| listEmailConversations / getEmailConversation / getEmailMessage | support-only 的有界收件/往来/纯文本 DTO，transactional ID 拒绝 |
| openEmailContent | 授权后按 messageId/attachmentId 读私有 raw 或附件流；不暴露对象 key 或签名公共链接 |
| listEmailActivity / getEmailReceipt / getEmailAttempts | 全部七类出站的元数据、脱敏目标、provider ID、稳定失败码和尝试事实；不读认证正文 |
| retryEmailWork / deleteEmailContent | 有界安全重试或先冻结再删除；unknown 不能通过重试获取发送权 |
| getEmailDiagnostics | 本地配置 presence/invalid、真实失败计数与明确的 remote unverified；D1 失败抛错，不伪装零失败 |

command 必填 source、requestKey、不可变 UTC ISO requestedAt；source/requestKey 使用现有 ID 上限，不要求 UUID。首次受理允许过去 7 天及未来 5 分钟，重放先查凭据再校验时间。同键不同目标、内容、来信 ID、命令类型或 requestedAt 返回冲突。acceptedAt 表示 D1 接收意图，不表示 Cloudflare accepted，更不表示 delivered。

R2 prepared 先持久，D1 batch 再原子写 message/request/conversation/send 待办。主库受理返回丢失时保留原 command/key，查询或重放恢复；not-found 不是“肯定未发”的证明。内容清除后凭据 retired，原键返回原 ID 或内容到期，不能通过刷新时间/换键掩盖未知。

输入字段与数组均有界，subject 无 CR/LF，人工正文为纯文本。limit 1–50，cursor 为有界不透明游标。入站主题可 null；未解析 text 为 null，成功但无 text 可为空字符串；附件仅 ready 时完整。出站 envelope/receivedAt 可空，入站 receipt 为空。事务 receipt.conversationId 为空，不建立可在客服界面浏览的认证往来。

草稿sessionStorage key包含compose服务端传入的真实管理员ID与目标，切换管理员不加载他人的未知意图；该prop不授予身份。sent页面就地以`NuqsAdapter`包URL筛选组件，筛选触发服务端数据刷新；不增加全局provider。网页 adapter 每次 requireAdmin；机器操作使用既有 admin principal 和 scope，source actor 由受信任上下文生成，不接收 HTTP role/actor flag。反馈内部调用者负责管理员授权，邮件不反向查反馈。UI错误使用三语 keyed message；HTTP稳定码映射由共享 API mapper 维护，provider 原始错误和数据库参数不返回用户或生产日志。

<a id="transactional-contract"></a>
### 五类事务邮件

[transactional.ts](../../packages/saas-server/src/modules/email/outbound/transactional.ts) 保留验证、重置、邀请、封禁和解封生产者；[templates.tsx](../../packages/saas-server/src/modules/email/outbound/templates.tsx) 保留原模板、转义、recipient locale 与固定英文 ban/unban 例外。内部原因没有进入 payload 的字段。旧 `src/utils/email.tsx` 在调用、测试与 preview 脚本迁走后删除，无永久转发层。

`submitTransactionalEmail` 是受限内部能力，不是后台任意模板 API。验证/重置/邀请必须传创建 token 时确定的绝对 contentExpiresAt；不能用重试刷新秘密寿命。验证/重置在同一创建链路生成不含 token 的随机 operation key；邀请显式重新签发才使用新 operation key。ban/unban 使用持久 event ID 与创建时间。封禁/解封不含认证秘密，传 null 后使用普通内容保留。

新 Queue 只带 messageId。历史 `email.send` 仅通过 [legacy adapter](../../packages/saas-server/src/modules/email/outbound/legacy.ts) 使用原生 Queue message.id 建立受理；先查原 key，保留 found/unknown/retired，不再获取新发送权。认证类由应用注入 Identity 的只读 BetterAuth proof 投影：重置读取 native verification adapter，验证使用原 JWT 签名与 exp，同时保持当前收件邮箱、封禁与已验证状态条件；不兑换 proof、不回退旧 KV。邀请仍读原邀请记录的绝对 expiry，已失效则不再发送。历史部署“已发但未 ack”的旧消息没有凭据，迁移不保证消除该窗口重复；旧消息排空后再移除有限分支。

BetterAuth auth factory 由 Identity 组合，只显式接收所需的 `TransactionalEmailSender` reset/verify 方法。callback 原 token、source/key/requestedAt 和绝对 contentExpiresAt 不变；Email 持久受理后返回 void，不生成 token、修改认证状态或替代 BetterAuth 原生响应。该能力通过 [应用邮件组合](../../packages/saas-server/src/composition/communications/email.ts) 提供，没有领域到 application 的反向导入。

历史认证邮件使用独立的 [Identity proof 装配](../../packages/saas-server/src/composition/identity/email-proofs.ts)，不反向构造含邮件发送回调的完整认证服务。[应用层 proof authority](../../packages/saas-server/src/composition/identity/proof-authority.ts) 使用 Better Auth minimal context，与认证写路径共享 Identity Repo 的存储 adapter、hashed verification 配置与 secret 校验；原生 plain identifier 兼容读取及过期清理仍由 Better Auth 执行，不复制 hash 或 lookup。proof 与用户事实借用同一请求 D1 session，存储失败继续传播为未知。

localhost 持久记录为 simulated 且没有待发送任务，保留原 `=== … email - logged, not sent (localhost) ===` 专用日志供验证/重置 E2E 提取 URL；硬 guard 禁止本地调用远端 EMAIL，无论 preview/NODE_ENV/binding remote 值如何。认证正文仅在受控 localhost 模拟日志输出，生产日志及后台内容路由不可读取。

### Worker 与 Queue

[email adapter](../../packages/saas-server/src/modules/email/inbound/worker.ts) 只映射 envelope/raw/receivedAt 等小值，后台回复不保留 ForwardableEmailMessage。解析 consumer 可重入；发送 consumer 必须先获取新的 durable attempt claim。队列 `cf.email.sending.message.*` 先走平台事件分流，不把没有 runAt 的平台事件当 scheduler job。

<a id="cross-domain"></a>
## 反馈和通知边界

反馈拥有联系编排和“联系哪个人”的判断；邮件只记录收发事实。调用 `source={kind:"feedback",id:feedbackId}`、`requestKey=contactId`、`requestedAt=contact.createdAt`，收件地址为明确快照；反馈不导入邮件 store、parser 或模板。反馈已知原 accepted/retired 时只恢复原关联，当前编辑正文不意味着另发一次；无证据时只可将同一原键交邮件裁决。新内容需要明确新联系。

邮件不发布通知、更新反馈 handled、推导阅读状态或级联删除其它域数据。账号删除对 `matchedUserId` 只 SET NULL，不能抹掉发送凭据或使旧请求复活。

<a id="ingest"></a>
## C1 入站与持久解析

1. 验证基础客服收件地址/plus detail 语法，raw 流只消费一次并按实际字节计数，25 MiB 上限不只信 rawSize。
2. 完整 MIME 先写私有 R2，再用 D1 batch 保存往来/消息/parse 待办；Queue 故障不撤销已经持久接收的原件，cron 可恢复。
3. byte-identical 重复使用 mailbox+标准化 envelopeFrom/envelopeTo+raw 指纹去重，不能用 RFC Message-ID 作为全局唯一键；相同 ID 不同内容分别保存。
4. 解析采用有期限 lease 与 generation/attempt CAS。过期可重解析，loser 的零行更新不会提交附件或改往来；发送权不能复用该 lease 规则。
5. parser 限制 raw 25 MiB、派生正文 512 KiB、100 附件、30 深、256 KiB headers、256 MIME parts。超限或失败保存原件，后台明确列表不完整；嵌套 rfc822 原件作附件保留。

Cloudflare inbound 没有本域已确认的稳定 event ID。R2/D1 持久化失败经 adapter `setReject` 拒收，不能宣称会自动 SMTP 临时重试；拒收状态与平台日志仍需远端核验。重复已保存记录但其原件丢失也不能报告接收成功。

<a id="threading"></a>
## C2 往来与异步回复

`email.replyTo` 必须是 Cloudflare Routing 指向本 Worker 的客服地址，并启用 subaddressing；配置外部邮箱或仅存在该值不能证明回复会进入本平台。不要求 catch-all。生成 `base+128bitToken@domain`，检查 local-part 64 字节边界；token 保留大小写，只作往来定位。

未知/过期但语法合法的 plus detail 仍接收为新往来。token 命中还需联系人兼容；没有 token 时仅在真实 In-Reply-To/References 对应唯一、兼容 support 往来时归并，不按相似主题/时间或 provider ID 猜测。多候选保留独立往来。

回复只使用已存的单一 replyAddress，Reply-To 与 From 不一致在后台提示；歧义或无地址时拒绝回复。In-Reply-To/References 只用真实 RFC IDs，provider 返回 ID 不假定是 RFC Message-ID，Cloudflare 不允许自造 outgoing Message-ID。管理员在任意后续请求通过 inbox ID 回复，不依赖即时 `message.reply()`。

<a id="recovery"></a>
## 发送、未知结果与恢复

| submission | 含义与恢复 |
| --- | --- |
| pending | 意图与内容已持久，尚无有效发送 claim；Queue/cron 可以唤醒 |
| sending | 已原子取得不可续领 attempt token；重入不能再次调用平台 |
| accepted | Cloudflare 返回受理与 provider ID；送达仍独立观察 |
| not-accepted | 已知未受理；仅安全、预算内且内容有效时能新增 attempt |
| unknown | claim 后失联、返回不明确或结果无法持久；禁止盲重发 |
| simulated | 本地受控日志，永不升级为未来 pending |

D1 claim 用 pending/ready/purgingAt/nextWorkAt/sendGeneration 条件更新；同 batch 只为 activeAttemptToken 赢家插 attempt。schema 的 runtime 默认生成 ID，条件 INSERT 保留这些绑定默认值，不在 SQL 自造随机 ID。最多 5 次发送尝试，仅文档明确的前置拒绝可安全重试；不明异常保守为 unknown。

10 分钟失联发送变 unknown，保留原 attempt。原执行者稍后取得真实结果可结算同一 token，不能获取第二发送权；已有 accepted 不会被迟到 unknown 回退。数据库与 SMTP 没有共同事务，不承诺 exactly-once。管理员若明确新建意图须自行面对重复风险，通用重试不会换键。

### 平台投递观察

[event schema](../../packages/saas-server/src/modules/communications/schemas/email-event.schema.ts) 验证账号、From 域、schemaVersion、event ID、recipient 与 terminal 语义；仅受信任 Queue producer 进入，没有公开 HTTP 上报权限。缺配置账号、错域、未知版本或无效语义拒绝投影；数据库 I/O 故障才重试。

事件先入账再在同一 batch 用 ledger SQL 投影，按 exact provider ID+recipient 关联。事件可先于发送结果保存，结果提交后 reconcile；deferred 不覆盖 terminal，矛盾 terminal=conflicting，complaint 单独记时。delivery 不伪装 accepted/delivered/read。

现有 Queue max_retries=5，没有已配置 DLQ。D1 failed/unknown 和后台列表负责应用恢复；平台事件在持续 D1 故障期间耗尽重试仍可能丢失，delivery 保持 unobserved，不能编造送达。

<a id="storage"></a>
## 内容、保留与清理

R2 使用 `mail/inbound/<ingestToken>/raw.eml`、同前缀下 `parsed/<generation>/text.txt`/parts，以及 `mail/outbound/<requestToken>/prepared.json` 与 support `body.txt`。完整 MIME 保留全部头、编码、HTML 和 inline 内容；派生纯文本/附件不取代它。prepared 是实际发送 builder 快照，不冒充 Cloudflare 最终生成 Date/Message-ID/DKIM 的线上 MIME。

下载通过授权 Web route，private/no-store、attachment、nosniff，规范化 filename；无公共 mail CDN，也不把邮件写进 cms_media。内容路由在 R2 读取前检查 support purpose、关系和到期；transactional prepared 永不可下载。后台活动只读脱敏元数据。

| 数据 | 保留与恢复 |
| --- | --- |
| support 内容 | 接收/受理起 180 天，先 purging 再删除；sending/unknown 的唯一核查依据受到保护 |
| 验证/重置/邀请内容 | 按原 token 绝对到期清除，unknown 也删除过期秘密，但不解锁重发 |
| message/attempt/event/request 元数据 | 400 天；清除内容后 request retired，仅留原键/ID/时间，按 FK 顺序清理 |
| 失去引用的 staging/旧 generation | 至少 48 小时且 D1 查询成功才清；存在有效解析 lease 时跳过孤儿扫描 |

[constants](../../packages/saas-server/src/modules/email/constants.ts) 是上限唯一来源，[maintenance](../../packages/saas-server/src/modules/email/maintenance.ts) 扫描已有超期行。内容冻结与发送 claim 竞争相同状态：冻结先赢则禁止新发送；已取得权的执行者不能被事后标记撤回。先 D1 保存 purgeKeys 删除清单，再 R2 数组删除，最后 batch 清空字节引用/地址/附件并退役请求；任何一步失败可恢复，绝不先删行后丢对象位置。

CMS 现有 orphan sweep 只扫描 `cms-images/`，不触及 `mail/`；邮件 sweep 反向也不碰 CMS。邮件每 pass 最多 100 内容行、10 页 R2 list、500 孤儿删除；引用检查含 raw/prepared/body、附件、请求与 purge manifest，使用单 SELECT/EXISTS 符合实际 D1 限制。R2 cursor 只作进度，KV put 强制 7 天 TTL。主库读失败直接中止，不能把故障当“无引用”。

<a id="database"></a>
## D1 原子边界

唯一表定义和索引在 [email-schema.ts](../../packages/saas-server/src/modules/email/storage/email-schema.ts)：conversation/message/request/attachment/attempt/delivery_event 六表。时间 timestamp_ms、runtime 默认 ID、无 SQL DEFAULT；主 schema 只汇出与关系。source 为小值而非跨域 FK，user 关联 SET NULL。新迁移统一由整合生成并审阅，不在邮件子任务生成第二份。

原子批次分别覆盖接收+parse待办、出站message/request/conversation、send claim+赢家attempt、原结果+projection、事件+ledger投影、解析generation+附件、删除最终退役。条件更新零行不会抛错，依赖写必须自身有winner条件或同batch清理，不能把 batch 当自动回滚零行语义。

<a id="diagnostics"></a>
## C7 运维与可观察性

运维页显示 From/客服回复地址、EMAIL/R2/Queue 绑定 presence/invalid；不输出配置秘密。远端域、Routing、plus 与事件订阅一律 unverified，提供 Cloudflare 跳转。`EMAIL_REPLY_TO` 当前是否真的路由到 Worker 必须由远端配置验证，不能用只读 scalar 宣布就绪。

活动列表覆盖全部五类事务与两类 support，按最多90天的半开时间区间/类型/提交/投递筛选，稳定游标分页。脱敏快照仅保留local和每个域段首字符。unknown、not-accepted、parse failure 可定位到消息和 attempt，安全重试仍由服务裁决。生产日志不记完整地址、正文、token 或原驱动错误；共享 D1 参数 logger 已关闭。后台使用当前 URL locale，机器标识与用户原文不翻译。

<a id="source-layout"></a>
## 实际源目录

```text
packages/saas-server/src/modules/email/
  index.ts / contracts.ts / ports.ts / service.ts / constants.ts / rules.ts
  maintenance.ts / transactional-payload.ts
  reading/   service.ts / content.ts / diagnostics.ts
  inbound/   worker.ts / raw.ts / ingest.ts / parsed.ts / parse.ts
  outbound/  service.ts / send.ts / cloudflare.ts / activity.ts
             events.ts / local.ts / templates.tsx / transactional.ts / legacy.ts
packages/saas-server/src/modules/email/repository/  contracts.ts / client.ts / index.ts
packages/saas-server/src/modules/email/storage/email-schema.ts
src/schemas/email*.schema.ts / api/email.schema.ts
packages/saas-server/src/runtime/http/admin/routes/mail.ts
apps/starter/host/src/app/[locale]/(app)/(admin)/admin/mail/
```

公开消费者通过 index 调用，本域内部才访问 parser；[Email Repo](../../packages/saas-server/src/modules/email/repository/README.md) 由应用注入。模板归 renderer、Cloudflare 错误归 transport、状态 claim 的 SQL 与原子批次归 Repo、R2/Queue/provider 的调用顺序归邮件服务、外部权限归 adapter。五类 producer 只改邮件调用段，其业务、token 存储和封禁清理继续由原 owner 负责。

<a id="acceptance"></a>
## 验证与未核验范围

2026-11-01 追加复验以[入站任务](../../.controller/communications/tasks/email-inbound.md)为准：当前 root 的 17 文件、102 项 unit 通过；下表保留此前冻结候选的证据，不能合并为当前整套通过。标准 GA 新增邮件 UI 首轮因 `beforeAll` 失败导致 11 项 skip、0 项通过，并非配置缺失的条件跳过。已修正测试中超过 32 字符的未知 plus detail，改用原生地址构造并在投递前确认 token 未命中往来；含 `expect.poll` 的收信 fixture 移到实际 test 上下文。该测试文件 type-aware lint 通过，rules 3/3 定向复跑通过（已含在上述 102 项中，不另累计）；hazu #39361 已确认在停止中的标准 GA 逐份 check/apply 该单文件修正并核对上述日志。

最新统一 runner 的 `/tmp/xsaas-admin-final-validation-20261101/e2e-supplementary-5.log:37–47` 已逐项记录邮件 11/11 PASS、0 skip；整轮 36 PASS/4 FAIL 的失败均为 CMS，不计入邮件，也不将整轮记为通过。该结果覆盖未知 plus/重复入站、原件及附件点击下载、三语明暗窄屏断言和四种 synthetic 读态展示，不将 synthetic 展示等同真实失败/清理流程已运行。hazu #40015 已将 capture-only 5 行补丁采入标准 GA；其最终 lint 通过，但补丁采入后没有重跑这 11 项业务。

独立有限首屏复核使用同一 130.4 秒候选产物和隔离 ready fixture；`observations.json`、`visual-email-top.log` 与六张 viewport 图均已核对。六态为三语 × 明暗、390×844；scrollY=0、documentWidth=390、header top/bottom=0/56，标题 top=128（浅色）或 124（深色），主题背景分别为 rgb(255,255,255)/rgb(20,20,20)，浏览器错误为空。实看页头、标题、状态提示和卡片均无遮挡/横向溢出。旧 en/es fullPage 图中的 header 偏移来自截图时页面仍停留在链接滚动后的位置，属于捕获问题，不认作产品故障。该次六态视觉复核独立于业务 11 项，不额外累计测试；四种 synthetic 状态仍只验证展示，不证明生命周期 Worker 已执行。

| 场景 | 已有证据与最终接收者 |
| --- | --- |
| C1 | 入站20项真实 workerd D1/R2、33项局部unit/schema/SSR/下载检查通过；统一浏览器已验证本地Worker入站、后台正文、私有原件/附件授权与字节。重复/并发、缺头、plus、verified仅关联、lease/stale CAS、持久化/解析故障、HTML-only 与超限见[入站Task](../../.controller/communications/tasks/email-inbound.md) |
| C2 | 出站14项 D1/R2 用例覆盖同键竞争/原意图、邮箱变化、R2/D1/Queue失败、claim/结果丢失、unknown、5次安全重试、模拟和认证隔离；浏览器模拟回复及sent真实下拉筛选→URL→刷新通过。Cloudflare transport 替身不代表SMTP送达 |
| C7 | 生命周期原8项通过，改动后的早到事件/错recipient关联/新增claim-delete竞争3项定点全部通过；真实D1发现的compound限制已修为单SELECT/EXISTS。删除失败manifest、认证expiry/unknown和孤儿/CMS隔离均有真实存储证据 |
| 既有业务 | 模板8项、scheduler worker24项和共享job handlers12项已通过；出站8项unit与认证expiry最后定向2项通过。ban/unban与邀请相关生产者回归4文件54项真实workerd/D1/KV全部通过，保留真实清理；注册/验证/重置与team邀请URL浏览器回归全部通过 |
| 整合 | fazuro #21614确认15项业务浏览器通过；sent真实筛选与主题2项观察经定向重跑通过，所选17个场景均有通过证据。浅/暗色在控件可用且动画结束后对比度16.558/13.402，无浏览器错误；原观察器失败日志保留。最终门禁见[实施整合](../../.controller/communications/tasks/implementation-integration.md)，不操作18788 |

本域最后typed lint通过；冻结候选的typecheck/lint通过，全仓audit仍有既有及并行图诊断，结果与日志见整合Task，不宣称完整门禁已过。共享候选已以 `POST /cdn-cgi/local/email` 通过 Worker入站→Queue解析→后台正文/附件→人工模拟回复浏览器链；这仍是本地平台路径。

本地C1/C2/C7路径已有真实存储与浏览器证据。未实施真实账号/DNS/Routing/subaddressing/事件订阅操作、真实外发或部署；远端收信与delivered仍未核验，不能以本地accepted/simulated冒充。

## 官方依据

以下资料于 2026-11-01 重新读取，优先于 skill 示例；未核验真实账户。skill 的 DO 邮箱示例和主题兜底合并不是本项目必须采用的约束。

- [email handler](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/)：raw 单次流、envelope、setReject、即时 reply 限制、Cloudflare 第一条 Authentication-Results 的信任边界。
- [Workers Sending API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)：structured builder、`EmailSendResult.messageId`、错误码。
- [发送头约束](https://developers.cloudflare.com/email-service/reference/headers/)：Message-ID 为平台生成，In-Reply-To/References 可设，每头 2,048 字节。
- [Routing 规则与 subaddressing](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/#subaddressing)：启用后基础规则匹配 plus 地址且 `message.to` 保留 detail。
- [事件订阅](https://developers.cloudflare.com/email-service/reference/event-subscriptions/)：Sending 六类事件、eventId/messageId/recipient、terminal、时间与 schemaVersion；不发布 Routing 入站事件。
- [限制](https://developers.cloudflare.com/email-service/platform/limits/)：收发 25 MiB、Routing 状态不能代表 Sending 投递成功。
- [活动日志](https://developers.cloudflare.com/email-service/observability/logs/)：平台发送预览约七天，不能充当持久邮箱。
