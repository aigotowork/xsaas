---
schema: document
description: 一次性反馈提交、后台处理与跨渠道联系的领域契约设计
---

# 一次性反馈

> [文档地图](../README.md) · [领域入口](README.md)

本文落实[已确认方案](../../.controller/communications/proposal.md)与[场景 C3/C4](./README.md#场景与验收边界)。2026-11-01 已按获准的[精简实施交付](../../.controller/communications/implementation.md)完成F1/F2及本地隔离验收：一次提交、两态处理、最小联系关联，通知消费同步原子发布。两个真实联系渠道、真实D1与后台适配累计31个场景、AntD反馈浏览器4条核心路径均有通过证据；共享主题/发送筛选观察最终也已通过。实际实现/接线/验证及限定范围以[反馈实施任务](../../.controller/communications/tasks/feedback-implementation.md#最终验收)、[F1](../../.controller/communications/tasks/feedback-f1.md)与[F2](../../.controller/communications/tasks/feedback-f2.md)为准，不能将历史[设计交付](../../.controller/communications/tasks/feedback.md)视为运行完成。

## 领域决定

| 概念 | 唯一事实与边界 |
| --- | --- |
| 反馈 `FeedbackSubmission` | 一次不可修改的原始提交，正文、可选联系邮箱、提交入口、提交时的可信账号关联；用户收到成功即完成 |
| 后台处理 | `new` / `handled` 两个状态，只供管理员分拣；联系、邮件送达、通知已读均不自动改变它 |
| 反馈联系 `FeedbackContact` | 管理员选择一个渠道联系原提交者的编排记录，连接反馈与邮件/通知受理事实；不是反馈回复或用户会话 |
| 邮件来信 | 正文、附件、邮件往来和邮件处理由[邮件领域](./email.md)拥有；不因出现在统一后台就复制成反馈 |
| 通知 | 内容、发布与独立阅读事实由[通知领域](./notifications.md)拥有；反馈联系只请求一个可靠关联用户 |

反馈没有用户侧列表、详情、进度、会话、回复、修改或补充材料接口；无附件、team 归属、指派、优先级、SLA 或用户评分。本轮不自动向所填邮箱发送收件回执，不自动从邮箱匹配账号。用户的后续邮件回信走客服邮件收件箱，不追加到原始反馈正文。

`userId` 只来自入口读取一次的可信 session，可空；`contactEmail` 是未经验证的外部输入，可空。两者互相独立：登录者也可填写另一个邮箱，匿名者也可填写一个恰好存在的账号邮箱。均不能据邮箱建立/升级用户关联、授权读取账号数据或站内通知。反馈是平台级收集，无需当前 team；不保存 session 的选中 team。

## 入口与权限

以下 URL 是实施落点决定；新增匿名写与 admin adapter 不扩充公开 bearer scopes，公共接入由整合排写入。

| 边界 | 入口与身份 | 映射 |
| --- | --- | --- |
| 用户 Web | `app/[locale]/(marketing)/feedback/page.tsx`，复用既有公开页面布局；服务端页 + 小客户端表单，匿名可用 | `contracts/browser/feedback.ts` 声明浏览器契约，`actions/operations/feedback.ts` 通过注入的 `FeedbackService` 绑定既有业务，表单调用 `actions/generated/feedback.ts`；成功只显示“已提交”的本地终态 |
| 公共提交 machine endpoint | `POST /api/feedback`，仅 JSON、仅提交；`packages/saas-server/src/contracts/public/feedback.ts` → `packages/saas-server/src/runtime/http/routes/feedback.ts` | 与表单消费同一原生 `FeedbackService`；允许无凭据客户端；由公共契约派生 HTTP、OpenAPI、SDK/CLI，显式隐藏 MCP 工具 |
| 现有公共 REST/MCP | 认证按 operation policy；反馈为显式 `auth: "none"`，不公开为 MCP 工具 | 不通过空 scope 绕过 bearer 操作的认证 |
| 后台 Web | 统一通信入口的反馈列表/详情与联系操作 | cookie 管理员经 `requireAdmin` 与 `isLiveAdmin`；所有查询/修改先授权，再读业务数据 |
| 后台机器接口 | 后续挂载 `/api/admin/v1/feedback`、`/:id`、`/:id/handling`、`/:id/contacts` 和联系受理查询 | `adminOperation` → 校验 → 同一个服务；查询复用 `admin:read`、写入复用 `admin:write`，实时管理员检查；仅派生 `/mcp/admin` |

公共 JSON 入口不解释 bearer，带 `Authorization` 拒绝为 `INPUT_PARSE_ERROR`，指明该入口仅接受匿名或同源 cookie。Cookie 关联只在同源请求成立后解析；带 cookie 且无法确认同源则拒绝。浏览器跨源 POST 拒绝，不开放第三方 CORS；无 Origin、无 cookie 的服务端客户端可匿名提交。Web action 保留框架的同源防护。不能由提交者伪造 `userId`、来源、处理状态或管理员身份；这些字段进入严格输入对象即拒绝。

Web Action 的准入上下文从真实 session 派生 submitter；公共 JSON 绑定在 `packages/saas-server/src/runtime/http/routes/feedback.ts`，通过同一 operation 上下文取得可信身份与 clientIp，再调用注入的 `FeedbackService`。Worker HTTP runtime 显式接收 `readCookieSession`，应用组合将它绑定到现有 Better Auth `getSessionFromRequestCookies(request)`。不把 Request、cookies、headers 传进领域规则，也不在 Worker 调用框架 `cookies()`。读取只发生在传输保护之后；身份后端不可用返回可重试错误，不静默改成匿名，过期或无 cookie 正常作为匿名。

后台公开服务自行校验可信上下文，不接收调用方提供的 actor：存在 `getBearerPrincipal()` 时通过注入的 `AdminIdentity.assertPrincipal({scope,principal})`，校验 personal audience、实时管理员及该操作 scope；无 bearer 时复用 `requireAdmin` 与注入的 `AdminIdentity.isLiveAdmin({userId})`，再从真实 session 派生执行人。不得把任意 `{userId}` 或客户端 actor 当作授权；审计处理人、联系执行人均取校验结果。校验先于业务输入和反馈数据读取；适配器的 `adminOperation` 防护仍保留，不能只依赖注释承诺适配器已鉴权。

列表、详情、联系列表和受理查回要求 `admin:read`，处理变更和发起联系要求 `admin:write`。写入后的返回详情、目标资格读取由私有 loader 完成，不能再次调用公开读入口而使 write-only 凭据隐含依赖 read scope；一次领域操作内复用其已通过的授权。纯规则不依赖 cookie、principal 或 D1；此处只在 server-only 服务边缘复用现有机制，不新建鉴权框架。

共享实施贡献：`STATIC_PUBLIC_ROUTES` 的 `/feedback`、机器路由的 `NON_LOCALIZED_PATH_SEGMENTS` 归属检查、每个 locale 的表单/后台/错误文案、sitemap 与 llms.txt 的公开页面导航、独立提交接口的输入/错误说明、内部 admin 文档生成。人可发现入口由[公共 footer](../../apps/starter/host/src/app/[locale]/_components/site-navigation/footer.tsx)的本地化 `/feedback` 链接提供，复用 Client.Feedback.title；sitemap/Markdown 注册不能替代此入口。公共提交接口不加入 bearer API catalog，不把它伪装成 `/api/v1` 操作。机器错误不翻译；页面与 action 的可见文案走既有 i18n；共享文件由整合协调写入。

## 输入、幂等与抗滥用

表单和 JSON 共享 `packages/saas-server/src/modules/communications/schemas/feedback.schema.ts`；使用 `@xsaas/saas-server/contracts/validation.ts` 的 `v`、有界字符串、`emailString`、`normalizeEmail` 与现有字段规则。所有上限同时在服务边界成立，不依赖浏览器 `maxLength`。

| 输入 | 决定 |
| --- | --- |
| `submissionKey` | 必填 UUID v4，固定 36 ASCII 字符，由客户端开始一次提交时生成；Web action 放 body，JSON 的 `Idempotency-Key` 头由适配器映射，JSON body 不再放第二份键 |
| `message` | 1–4,000 个 UTF-16 code units，换行统一 LF、外层 trim 后校验；纯文本，转义展示，不接收 HTML/Markdown 执行内容 |
| `contactEmail` | 可空；空串/空白归 null，非空用 `emailString()` 的 `EMAIL_MAX_LENGTH`（当前 255）和 `normalizeEmail`；不做账号存在性查询 |
| `sourcePath` | 可空、最多 512 字符；仅以单个 `/` 开头的站内 pathname，不含 query、fragment、控制字符；只作为不可信来源提示，后台按纯文本展示 |
| `captchaToken` | 使用既有 `CAPTCHA_TOKEN_MAX_LENGTH`（当前 2,048）；不入库、不参与内容一致性比较 |
| `locale` | 从已支持 locale 集合验证；Web 取 URL locale，machine 可显式提供，缺省用既有请求 locale 解析；只决定界面/联系语言提示，不写 locale cookie |
| 其他字段 | 严格对象拒绝；没有任意 metadata、数组或上传字段 |

JSON 原始请求体上限 32 KiB，限制必须在完整解析前计数，不能只信 `Content-Length`。Web action 采用既有框架解码前上限：本仓 `next.config.ts` 显式配置 `SERVER_ACTION_BODY_SIZE_LIMIT`，当前为 CMS 图片 10 MiB 加 1 MiB，即 11 MiB；不是 Vinext 缺省 1 MiB，也没有反馈专属 32 KiB 解码前限制。本轮不为反馈改变全局 CMS 上传上限；字段上限在 action 解码后校验，不能声称其保护了解码阶段。两个入口的实际预解析边界均须在隔离验证中检查。

联系操作只接受邮件/通知领域的有界内容 schema，不接受附件/任意收件地址/任意 userId；本领域附加 `requestKey` 必须 UUID v4（36 字符）、id 用 `idField()`、邮件 subject 1–200 且无 CR/LF、通知 title 1–160、text/body 1–4,000 字符；本地化变体数及总字节数沿用通知上限，不新增反馈专属配置。

### 提交顺序与键的含义

1. 入口限制大小、同源/内容类型，严格解析并规范化输入，读取一次可信 session 与请求 locale。
2. 对全部请求收取同一 `feedback-submit-ip` 桶：可信 IP 每小时 20 次；登录再收 `feedback-submit-user`：账号每小时 10 次。action/API 共用桶，不重置成功计数，重放也消耗预算。
3. 按全局唯一 `submissionKey` 读取已有记录。若规范化的 `message/contactEmail/sourcePath/locale` 与提交时 `userId` 完全相同，返回同样 `{success:true}`；不重新校验已消费的 Turnstile token，不触发新联系。若不同，返回中性冲突，不透露正文、账号或哪个字段不同。
4. 没有原记录时，按统一配置的 Turnstile enabled 决定是否验证。启用时缺失/无效 token 拒绝；同键并发可能先后消费同一 token，挑战拒绝时可再查一次已提交原行并套用步骤 3，尚无提交证据则仍拒绝，后续原键可恢复。验证服务故障为可重试不可用，不绕过。关闭时不强制 token；test mode 仅遵守现有配置语义，不能由请求字段开启。
5. 一条 D1 insert 保存完整提交，`new`、时间和服务端来源；唯一索引裁决并发。仅该索引冲突时读回原行、再次比较；其余数据库失败返回不可用。D1 持久化成功即可返回 `{success:true}`，不等待发信、入队或通知。

同键去重在反馈行存在期间持续有效，不以 KV TTL 作为正确性机制；重试不改变入口来源或绑定账号。`source=web_form|public_api` 由最先成功的入口写入，不属于可重试内容比较，允许两个适配器共享键恢复。匿名提交后登录再用原键会因身份变化冲突，不把旧反馈认领为该账号；页面应在身份变化时提示本次结果不确定，不能自动生成新键重投。

不按正文/邮箱合并不同键的反馈：相同内容可能是两次真实报告。页面在发送中禁止双击，超时保留本次键与输入仅在当前页面内存，成功清空；提交后要再次反馈必须明确开始新提交。API 首次与重放均返回 HTTP 200 `{success:true}`，不返回反馈 id、访问令牌、处理进度、邮箱存在性或读接口。键使用安全随机 UUID v4（122 个随机位），防猜测；即使知道键也只能看到通用受理结果或冲突。

限流复用现有 KV 计数器及 TTL/IPv6 `/64` 规范化，可信 IP 仅取 Worker 已清洗的内部头，缺失进入共享 `unknown-ip` 桶；不信客户端 `X-Forwarded-For`。KV 不是严格配额或原子去重：并发可能越限。本入口在 KV 故障时选定返回 503，不能套用公共 bearer API 的限流故障放行策略；D1 去重仍由唯一索引保证。不开新 KV namespace，不持久化原始 IP、UA、captcha token；不记录正文、邮箱、键值到日志。公开表单不自动发信，避免垃圾提交变成邮件轰炸。

## 原生服务契约

F1/F2 精确声明以 [contracts.ts](../../packages/saas-server/src/modules/feedback/contracts.ts)、[共享输入 schema](../../packages/saas-server/src/modules/communications/schemas/feedback.schema.ts) 和 [index.ts](../../packages/saas-server/src/modules/feedback/index.ts) 为准，不在本文维护副本。所有多参数操作使用一个具名对象，函数式模块，不增加 class、RPC 或 DI 容器。提交适配器传可信 submitter 与 clientIp；后台公开服务通过注入的 access port 取得当次可信身份，不接受 actor 参数，也不负责 HTTP 映射。当前服务契约隔离与实例生命期见[模块说明](../../packages/saas-server/src/modules/feedback/README.md)：根入口 `createFeedbackService` 显式接收 store/access/challenge/rateLimiter/emails/notifications/now，应用入口按请求组装，移除默认操作与旧 contact-only 工厂；本轮 SOURCE 尚未运行验证。

| 操作 / 类型 | 原生归属与保证 |
| --- | --- |
| `submitFeedback` / `SubmitFeedbackCommand` | [submission.ts](../../packages/saas-server/src/modules/feedback/submission.ts)：submission、可信 submitter、Worker 清洗后的 clientIp；成功仅 `{success:true}` |
| `listFeedback` / `getFeedback` | [admin.ts](../../packages/saas-server/src/modules/feedback/admin.ts)：先 `admin:read`，返回有界分页/单条详情；无邮箱列表字段 |
| `setFeedbackHandling` | 同一 admin 模块：先 `admin:write`，条件处理，不改正文或触发联系 |
| `FeedbackSummary` / `FeedbackDetail` / `FeedbackPage` | 原生 contracts；excerpt 是最多 160 字符的派生值，不另存正文；Date 由 wire mapper 转 ISO |
| 后台可信执行人 | [application access](../../packages/saas-server/src/composition/communications/feedback-access.ts)：复用既有 session/principal 与实时管理员检查；不对外传入 actor |
| `contactFeedbackSubmitter` / `FeedbackContactAttempt` | [contact.ts](../../packages/saas-server/src/modules/feedback/contact.ts)：先 `admin:write`；固定原目标、持久化联系、调用真实渠道；结果为原生 receipt 加本次 replayed 观察 |
| `getFeedbackContact` / `listFeedbackContacts` | 同一 contact 模块：先 `admin:read`；按原键查询/修复受理，或分页列出联系事实；均不发布新内容 |
| `FeedbackContactCommand` / `FeedbackContactReceipt` | 原生 contracts 直接引用邮件 EmailContent / EmailRequestLookup 与通知 UserNotificationCommand / Publication；target 保留该域查询结果或 unavailable，不混同联系 acceptance |

原生详情中的 contactOptions 由同一渠道资格规则投影。内容直接复用[邮件原生类型](../../packages/saas-server/src/modules/email/contracts.ts)和[通知原生类型](../../packages/saas-server/src/modules/notifications/contracts.ts)，运行时 schema 限制反馈场景更小的输入上限；后台机器参数和 ISO 投影归[wire schema](../../packages/saas-server/src/modules/api/schemas/feedback.schema.ts)，六条实际 adminOperation 归[后台 router](../../packages/saas-server/src/runtime/http/admin/routes/feedback.ts)。

`Locale` 复用既有声明；`EmailContent` 引用[邮件契约](./email.md#contracts)，`NotificationContent` 引用[通知契约](./notifications.md#service-contracts)，不另造长期可编辑副本。反馈通知 schema 严格拒绝 `target`。分页复用 `adminTablePaginationFields`（当前缺省 10，上限 500），page/pageSize 与 expectedRevision 另需非负/正整数检查，page 上限 100,000 防止任意 offset；列表暂不支持正文/邮箱模糊搜索。列表和详情只给管理员，邮箱不出现在列表；联系记录独立分页，详情不一次加载无界联系数组。wire mapper 明确把 Date 转 ISO，并返回 schema 推断类型。

### 处理状态与错误

| 现状与命令 | 结果 |
| --- | --- |
| `new` → `handled`，revision 相同 | 条件 update，revision +1，填 handledAt/handledByUserId |
| `handled` → `new`，revision 相同 | 条件 update，revision +1，清空 handledAt/handledByUserId |
| 目标 state 已相同 | 幂等返回现状，不覆盖原处理者或时间；即使重试带旧 revision 也不多做一次处理 |
| state 不同且 revision 已旧 | `CONFLICT`，重新读详情后由管理员决定；不能静默覆盖另一位管理员 |
| 联系成功/失败、邮件到达/送达、通知已读 | 不触发处理状态转移；“处理完成”是管理员显式动作 |

条件 update 必须带 revision 和原 state；零行更新时读取最新值，按上表重新裁决，不能只做“读后无条件写”。允许重新打开处理，仍没有用户进度或历史视图。

| 情况 | 稳定代码 / machine HTTP | 调用方动作 |
| --- | --- | --- |
| 输入、字段上限、非法来源路径、启用时 captcha 缺失/无效 | `INPUT_PARSE_ERROR` / 400 | 修改输入或重新取得挑战 |
| JSON 请求体超限 / 非 JSON | `PAYLOAD_TOO_LARGE` / 413（解析前）、`UNSUPPORTED_MEDIA_TYPE` / 415 | 缩小输入或改用 JSON |
| 提交键内容/身份不同、处理 revision 冲突、联系键改变渠道/对象/执行人，或目标域裁决在途内容冲突 | `CONFLICT` / 409 | 保留现状；管理员读回原记录，不自动换键 |
| 提交/联系限流 | `RATE_LIMITED` / 429 + Retry-After | 等待窗口，仍用原键 |
| 身份/DB/KV/挑战服务故障，尚无提交成功证据 | `SERVICE_UNAVAILABLE` / 503 | 保留原键重试；不能告诉用户已提交 |
| 管理员缺失/失效或无权 | 复用既有 `NOT_AUTHORIZED` / 401、`FORBIDDEN` / 403 | 重新认证；鉴权先于读业务数据 |
| 反馈不存在 | `NOT_FOUND` / 404，仅后台 | 刷新列表 |
| 无邮箱/无可靠 userId、目标用户已不存在、渠道不可用 | `PRECONDITION_FAILED` / 409（沿用现有 mapper），reason 区分 `feedback_email_missing`、`feedback_user_missing`、`feedback_channel_unavailable` | 显示不可用原因；反馈仍可处理 |
| 联系领域拒绝或投递未知 | 返回联系受理结果或目标领域状态，不伪装反馈提交失败 | 根据后文规则查受理、看目标记录 |

代码复用 `ActionError` / `RateLimitError` 与既有 problem+json 映射；`SERVICE_UNAVAILABLE`、`PAYLOAD_TOO_LARGE`、`UNSUPPORTED_MEDIA_TYPE` 已由共享整合补入 mapper、API 错误说明、各 locale errors catalog 与可操作拒绝的 `error-details`。Web action 超过框架总载荷上限时由 Vinext 在 action 执行前返回框架错误；fetch action 为 Flight 错误响应，不承诺公共 JSON 的 413/problem+json 格式。公共提交错误不返回存在的反馈标识或内容。已持久化的提交响应丢失属于未知结果，客户端同键恢复，不能另造“失败补偿删除”。

## 从反馈联系提交者

反馈拥有此编排；[邮件](./email.md)与[通知](./notifications.md)只接收各自领域请求，不反向读取反馈私有表。一次调用只选一种渠道；需要两种联系时是两次显式操作、两个键和两个独立结果，不设计自动双发。

| 渠道 | 前置条件与目标 |
| --- | --- |
| 邮件 | 原反馈 `contactEmail != null`，邮件发送入口可用；目标固定为该邮箱，UI 标注“填写邮箱，未验证”。不从 userId 回填账号邮箱；不附带账号私有信息、重置/认证链接 |
| 站内通知 | 原反馈可信 `userId != null` 且用户仍存在，通知服务接受该用户；不接受管理员在联系表单中输入另一 userId；删除账号后不可联系，不按相同邮箱重建关联 |

`handled` 的反馈仍可联系；联系操作不代表重新处理。管理员每次明确写对外内容：没有自动带原始正文、内部处理字段、管理员身份详情或后台反馈链接。通知不附反馈详情内链，也不诱导“继续回复”；邮件 Reply-To 由邮件领域的客服路由决定，用户回复会成为邮件往来。

按钮资格与提交时的目标选择都调用同一个纯规则 `selectFeedbackContactTarget({feedback,channel,relatedUserExists})`，由薄调用方读取当下用户存活事实；detail 的 contactOptions 是该规则的投影。available 只表示联系目标成立，不声称渠道已配置、可投递或一定可达；这些由目标服务返回，通知对已封禁账号的拒绝也由通知规则裁决。mutation 重新读实际反馈与用户事实，不信客户端预览，规则不复制成另一套手写 SQL 条件。

### 受理、重试与未知结果

1. 公开服务先按当次可信上下文鉴权并派生执行人，再解析内容及反馈 id，先复用已有联系键；对新操作执行渠道前置检查与 `feedback-contact-admin` 每管理员每小时 30 次限流。稳定键仅供去重，不代替当次权限或允许客户端指定执行人。
2. 原子插入 `FeedbackContact`，由服务端绑定反馈、执行人、渠道和目标快照。`requestKey` 全平台唯一；同键换反馈、渠道或执行人返回冲突。`contactId` 由表的运行时 id 默认生成，不能由调用者写 id。旧键复用旧记录和收件目标，不因页面重复点击新建联系。
3. 有本地 accepted/targetId 时直接恢复原 receipt；否则先按该键查目标领域，邮件 found/retired 或通知 Publication 均先修复关联并返回原受理。上述分支不调用首次受理、不比较本次正文，返回 `replayed=true`，明确“恢复原受理，本次内容未提交”。仍校验反馈/渠道/可信执行人绑定；目标清理或正文不可读不改变此规则。
4. 仅在没有受理证据、尚未保存 targetId 且处于首次受理窗口内，才用 `contactId` 作为相邻领域 requestKey，`requestedAt` 永远取 `contact.createdAt.toISOString()`，带后台 source 关联，调用该域的幂等受理；重试不得刷新时间。正文直接进入目标领域持久化记录，反馈联系不另存正文或 hash。该调用与在途首次受理并发时，仍由目标域完整规范化命令及唯一键裁决异内容冲突；已受理后正文不可被第二次调用替换。
5. 目标领域先持久化，才确认联系受理；邮件返回发送意图记录，通知同步完成 notification/receipt 的一个 D1 batch 并返回 completed Publication。反馈写入目标 id，不为通知等待后台发布。若跨域返回丢失、反馈关联更新失败或进程退出，联系仍为 `unconfirmed`。查受理必须走 primary/领域一致读取，不依据 KV、只读副本或队列状态；查询故障不能当作 not-found。查不到也不等于此前一定没执行：窗口内有命令时可用原键交目标域裁决，无命令只保留未确认记录，提示管理员重新填写后沿原键受理。第一笔成功受理才固定正文；此前只固定收件目标。
6. 明确拒绝保存 reason，反馈保留；纠正配置/暂时故障可在目标域首次受理窗口内同键再次受理。只有目标领域明确表明本次未受理时才能更新联系为 rejected，通知首次拒绝没有 durable 通知行；超时与不可读统一保留 unconfirmed。联系 accepted 不会因邮件下游投递失败倒退；邮件传输重试由邮件领域负责，通知无 Queue、取消/重试后台或 accepted 待办状态。

邮件首次受理窗口为创建联系后 7 天，通知为 24 小时；均先查已有键再判断首次窗口。`EMAIL_REQUEST_EXPIRED` / `notification_request_expired` 不证明过去从未受理：旧 unconfirmed 保持未确认并保存该原因，停止重投，禁止刷新旧 requestedAt。确需再次联系只能由管理员明确新建 contact 并提示可能已联系过。邮件查询 `retired` 带原 messageId，仍修复为 accepted 关联，但显示正文已到期且禁止重建；通知查询 null 可能是已清理，与未提交无法区分，依赖稳定 requestedAt 阻止过期旧键再发布。已经保存 targetId 的联系永不再调用首次发布来补一个“消失的目标”。

`replayed` 只描述本次 POST 的恢复分支，不入库，GET/list 仍返回原 receipt。true 不声称新正文经过比较或受理；false 只表示没有恢复既有受理，是否已受理仍看 acceptance，不能据它显示“已发送”。UI 对已 accepted 联系锁定内容，回放显示上述原受理提示并可打开原目标；正文过期后也不补建。历史查回 unconfirmed/rejected 后补写内容仍绑定该 receipt 的原 requestKey/channel，不能因浏览器没有原命令而自动新建联系；正在保留的未知命令及键也不能被历史切换静默丢弃。确需发另一段内容必须明确开始新的联系，不能把“不确定”当成新联系。

只有实际交给目标域裁决的命令才承诺其内容冲突检查；冲突返回中性 `CONFLICT`，不把已有 accepted 改成 rejected。有权管理员可打开目标记录。`getFeedbackContact` 在有权限时可重新查询目标受理事实并修复关联；它不提交正文或触发新发送。目标领域发布可恢复查询是实施前置，不能退化为“网络失败就新发一封”。

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant F as 反馈联系编排
    participant DB as 反馈 D1
    participant C as 邮件或通知服务
    Admin->>F: 联系(feedbackId, requestKey, 单渠道内容)
    F->>DB: 持久化 contactId 与目标快照
    F->>C: 用 contactId 幂等受理(source=feedback)
    C->>C: 保存正文与受理记录
    alt 返回受理证据
        C-->>F: 目标记录 id
        F->>DB: 保存关联 id
        F-->>Admin: 已受理（目标域另报投递/发布状态）
    else 超时或关联写失败
        F-->>Admin: 受理未确认，保留联系记录
        Admin->>F: 查询原 requestKey
        F->>C: 按 contactId 查原受理
        C-->>F: 原记录 / 未查到 / 查询不可用
        F->>DB: 有证据则补关联
    end
```

反馈只保存 accepted 关联，不镜像 provider 的 queued/sent/delivered/unknown 或通知的发布/已读状态。详情实时组合目标域的受理与投递/发布状态，无法读取时显示“联系记录暂不可读”，绝不把反馈变成失败。SMTP/外部发送没有 exactly-once 保证；本设计保证平台联系键不重复受理，不保证邮箱最终只见一次。

### 相邻契约映射

| 联系请求 | 采用的相邻公开契约与精确映射 |
| --- | --- |
| 邮件受理 | [sendEmail](./email.md#contracts)：`source={kind:"feedback",id:feedbackId}`、`requestKey=contactId`、`requestedAt=contact.createdAt.toISOString()`、`recipient={kind:"external",address:contact.recipientEmail}`、`content=command.content`；本场景不用 user 邮箱回填分支；保存 `admission.receipt.messageId` |
| 邮件恢复 | [findEmailRequest](./email.md#contracts)：相同 source/requestKey；found 关联 receipt.messageId，retired 关联原 messageId 并禁止重建，not-found 仍只准原键/原时间恢复；`EMAIL_REQUEST_CONFLICT` 映射 CONFLICT |
| 通知受理 | [NotificationPublisher](./notifications.md#service-contracts) 在 composition 处固定 namespace=`feedback-contact` 且只允许 user；`publishUserNotification({requestKey:contactId,requestedAt:contact.createdAt.toISOString(),userId:contact.recipientUserId,category:"account",content:command.content,feedbackContext:{feedbackId,contactId}})`；不传 target/expiresAt，采用该域默认到期；保存 publication.notificationId |
| 通知恢复 | 同一 publisher 的 `getNotificationByRequest({requestKey:contactId})`；Publication 只会 status=completed，存在即证明同步发布已提交，修复联系 targetId；null 仅表示当前查不到，不能绕过 24 小时首次受理窗口；`notification_idempotency_conflict` 映射 CONFLICT。首次明确拒绝只是错误，不产生可查询的 rejected 通知行 |

邮件 source id/requestKey 与通知 requestKey 均复用 ID_MAX_LENGTH（当前 255）；本域 `feedback_contact.id` 使用 `fbc_` + 现有随机 id 生成器，提交 id 使用 `fb_` 前缀，均受该上限约束。它们与外部 UUID requestKey 是不同身份；仍由 `$defaultFn` 产生，insert 不显式传 id。二者 source 关联仅后台可见。渠道当前状态通过各自契约展示，不映射成总 sent。

整合任务检查 source 关联的隐私投影、参数约束及一致读取；反馈编排不依赖 provider SDK、邮件 raw MIME、通知 fanout 私有实现。完整相邻语义分别见[邮件跨域边界](./email.md#cross-domain)与[通知 C4 编排](./notifications.md)。

## D1 数据与一致性

原生表定义见 [feedback-schema.ts](../../packages/saas-server/src/modules/feedback/storage/feedback-schema.ts)，共享迁移由整合负责；下表记录不变量。新表复用运行时 id/时间约定，所有状态/计数由服务写入或 `$defaultFn`，不得复制 commonColumns 内已有 SQL DEFAULT；不改变现有用户表，不加反馈字段到邮件表或通知表。采用 `packages/saas-server/src/modules/feedback/storage/feedback-schema.ts` 一次定义 submission/contact 全表，主 schema 导出及一份通信迁移交整合按[迁移指南](../data/migrations.md)生成、完整检查 SQL/snapshot，遇 table rebuild 停止；领域子 Agent 不生成或应用迁移。

| 表 | 列与不变量 |
| --- | --- |
| `feedback_submission` | 运行时 id；submissionKey；message；nullable contactEmail/userId/sourcePath；source；locale；state；createdAt/updatedAt；revision；nullable handledAt/handledByUserId。不可变原始提交，处理操作只改 state/revision/处理者与时间 |
| 同上 | userId 来源只限可信 session；账号删除时关联清空，不保留可重绑的邮箱→用户映射；handledBy 为审计用不透明 actor id，不使删除管理员阻塞反馈 |
| `feedback_contact` | 运行时 id；全局 requestKey；feedbackId；actorUserId；channel；recipientEmail/recipientUserId 二选一快照；acceptanceState；nullable targetId/lastErrorCode；createdAt/updatedAt（createdAt 永远用作 requestedAt）。无正文、附件、收件人列表或渠道投递状态 |

索引决定：提交键 `uniqueIndex(submissionKey)`；列表 `index(createdAt,id)`、`index(state,createdAt,id)`、`index(source,createdAt,id)`；账号删除清理 `index(userId)`。联系键 `uniqueIndex(requestKey)`；详情联系页 `index(feedbackId,createdAt,id)`；关联唯一 `uniqueIndex(channel,targetId)`（null 表示未确认）。按两个过滤条件共同查询时用更有选择性的现有索引再筛选，暂不为所有组合建索引。默认 `(createdAt desc,id desc)` 稳定排序；分页数据和 count 是同一条件的两个有界查询，可并行，管理台接受它们之间的轻微变动。

`userId` / recipientUserId 是 nullable，账号删除联动清空，优先新表 FK `ON DELETE SET NULL`（不增加现有表约束）；通知联系首次建立时必须只有 recipientUserId，账号删除后允许两个 recipient 字段均空，仍保留 channel 和既有 targetId，不得转成邮箱联系或重新绑定。联系邮件快照是用户当次提供的外部地址，不冒充账号身份。反馈关联 FK 指向原反馈，但本轮没有删除反馈接口/自动 retention sweep，也不因联系失败删除记录。若后续增加保留期/隐私删除，需一起定义 source 失效、submissionKey 去重窗口和已有记录清理；不能本轮暗设 TTL 之后允许重复入库。

| 写边界 | 可保证 / 不保证 |
| --- | --- |
| 一次提交 | 单 insert + 唯一键，响应成功已有 durable feedback；无邮件/队列依赖 |
| 处理变更 | 单条件 update 负责并发；若未来增加单独审计表，用一份 D1 batch 同写，不做两次跨 await 的写 |
| 联系建立 | 单 insert 保留业务联系意图；来源/目标从同次读取反馈派生，无请求指定收件人 |
| 目标受理 + 反馈关联 | 两域各自 durable write，顺序执行，不跨域 `Promise.all`、不承诺 D1 事务；按 contactId 查询恢复缺失关联 |
| 联系状态修复 | 按 contact id 与已有 target/state 条件更新；accepted 一旦确立不得被晚到的超时/拒绝覆盖，冲突目标必须报告内部错误 |

普通处理和联系不会修改原 message/contactEmail/提交关联；删除账号清空关系是唯一已定义的身份生命周期例外。原关联被清空后即使同键重试也不补回用户身份；返回通用冲突不会影响已保存反馈。若账号在联系检查后删除，通知域在受理/投递时落实存活规则；不能依赖 UI 的“可发送”按钮。

## 事件与工程职责

本轮定义操作结果的领域含义，不建通用 message bus、全局通信实体或反馈专属队列。`FeedbackSubmitted {feedbackId,createdAt}` 表示 durable 提交；`FeedbackHandlingChanged {feedbackId,state,revision,actorUserId,occurredAt}` 表示条件更新成功；`FeedbackContactAccepted {feedbackId,contactId,channel,targetId,occurredAt}` 表示查到目标域 durable 受理。它们不含正文、邮箱、captcha 或 session，不是浏览器可订阅事件。本轮没有消费者，故不要求新增持久事件表/outbox；将来若以事件触发外部副作用，需由拥有者同批持久化并接通现有 scheduler，不能靠进程内回调声称可靠交付。

```mermaid
flowchart LR
    Web[用户反馈页 / action] -->|规范输入与可信身份| Submit[submitFeedback]
    API[公共 JSON endpoint] -->|相同命令| Submit
    Admin[后台 / adminOperation / admin MCP] -->|可信 session / principal| Manage[反馈查询 / 处理 / 联系与实时授权]
    Submit -->|写提交事实| Store[反馈 store / D1]
    Manage -->|条件写与联系关联| Store
    Manage -->|幂等请求与查询| Contact[contact.ts 固定目标与参数映射]
    Contact --> Mail[邮件公开服务]
    Contact --> Note[通知公开 publisher]
```

`packages/saas-server/src/modules/feedback/` 按实际职责组织：`contracts.ts`（命令、读模型与公开能力）、`ports.ts`（必需依赖与持久化协议）、`rules.ts`（规范化比较/处理与渠道资格纯规则）、`submission.ts`（C3）、`admin.ts`（列表详情与条件处理）、`contact.ts`（F2 的 C4 编排）、`adapters/`（D1、可信后台身份与抗滥用 I/O）、`factory.ts`（按必需依赖组合七个操作）、`index.ts`（仅公开具名导出）。旧 `access.ts` / `store.ts` 已删除；实例由 [application/communications/feedback.ts](../../packages/saas-server/src/composition/communications/feedback.ts) 按请求组装，无默认服务。`tests/` 覆盖纯规则及依赖注入行为；纯规则不引入 Worker/DB。跨域参数映射留在 contact.ts，调用注入的原生 EmailSender / NotificationPublisher，不建额外 composition 容器或兼容转发。

`packages/saas-server/src/modules/communications/schemas/feedback.schema.ts` 保存共享输入与导出推断类型；`packages/saas-server/src/modules/api/schemas/feedback.schema.ts` 保存 machine/admin wire 表达，复用字段不另写业务规则；新 schema 加入 bounded-strings 检查。`packages/saas-server/src/runtime/http/admin/routes/feedback.ts` 绑定原生 contract、消费 context 中的 `FeedbackAdministration` 并投影 wire，`adminOperation` 由 API App 挂载，不 reimplement 服务。用户入口与后台页面/action 通过应用组装取得能力，公共 JSON 与 admin router 显式接收能力；领域类型从反馈 public entry 引用。D1/配置/安全挑战等机制放在 adapters/application，规则不拉入 `cookies()` 或 Cloudflare SDK；邮件/通知只依赖其公开原生能力，不直接写它们的表。

反馈持久化复用 `@xsaas/saas-cloudflare/database/index.ts` 的 `getDB`、既有 first-primary session 与 request cache，不建本域 Drizzle client。共享 DB 日志关闭由整合 owner 一处处理，避免开发日志输出正文、邮箱与键；不能为回避日志另造连接或降成副本读取。

后台统一通信入口的列表投影是判别联合：`{kind:"feedback",feedbackId,...}` 或 `{kind:"mail",mailId,...}`。支持来源筛选；反馈项显示两态，邮件项保留邮件自身状态，不能硬映射成统一工单状态。两个来源分别分页/游标，由工作台组合为独立来源页签；不拉全库在内存全局排序计数。反馈详情展示原文、填写邮箱标记、可信账号（若仍存在）、来源、处理按钮和独立分页联系记录；邮件项打开邮件详情，客服来信不自动生成 FeedbackSubmission。

页面结构复用后台既有 frame；反馈表单只有正文、可选邮箱、挑战与提交按钮。后台联系 block 独立承载渠道资格、预览、内容、稳定键及受理结果；父详情页不把投递未知画成处理失败。列表动作不直接“回复反馈”，统一称“联系提交者”；邮件发送后的往来交回邮件详情。 后台呈现采用统一 AdminConsoleProvider 下的 AntD/Pro，RSC route 保留授权与初读，列表和联系记录各用有界服务分页；公共反馈表单沿用站点设计系统。历史未确认/拒绝联系查回后，补写内容沿原 requestKey/channel 受理，已受理内容锁定；当前命令或历史选择未清除时不切换另一条历史，只有明确“新联系”才清空选择并产生新键。

用户最新选定管理后台使用 Ant Design；本域由同一 pomova 迁移 `admin/feedback` 的列表/筛选/分页、详情、处理按钮与联系表单/联系记录。RSC 初读和 URL 分页保持原职责，小客户端业务块直接使用 AntD Table/Descriptions/Form/Radio/Input/Alert/Button；共享 owner 在 admin/layout 内容区统一挂一次 `AdminConsoleProvider` 提供 SSR、locale、theme 与 React19 支持，反馈子树不重复包装，不建领域 provider/转发 wrapper，不加全局 reset。营销 feedback 表单保持现有组件。迁移保留可访问 label、纯文本展示、稳定键恢复、accepted 锁内容及原 safe-action/Valibot；最终浏览器证据按 AntD 候选收取。

## C3/C4 的实施验收推演

这是实施检查义务，是否已执行以实施任务证据为准；场景承诺仍以[单一场景源](./README.md#场景与验收边界)为准。

| 场景分支 | 必须观察的事实 / 实施检查 |
| --- | --- |
| C3 匿名无邮箱、无账号 | 成功仅一条 new 提交；无邮件/通知/用户详情链接；纯规则 + 服务 + 后续浏览器路径 |
| C3 登录与填写其他邮箱 | userId 恰为 session 用户，邮箱只作外部联系；伪造 userId/来源被拒，邮箱命中账号不建立关系 |
| C3 重复/响应丢失/并发 | 同键同规范化输入只有一行；已消费挑战可恢复；不同内容/身份 409 且无原文泄露；用实际 D1 验证唯一索引竞争 |
| C3 大小/滥用与故障 | 解码前拒超限、KV故障503、挑战启用/禁用、可信 IP 与共享桶；DB 写失败没有成功；前置失败不触发邮件 |
| C4 目标资格 | 无邮箱禁用邮件，无可靠 userId 禁用通知；关联删除后不按邮箱恢复；模拟并发删除时通知域重新裁决 |
| C4 重放与超时 | 同 requestKey 同目标只能受理一次；超时保留 contactId，经 primary 查询找到原 target；换渠道/对象冲突；无受理证据不能显示已发送 |
| C4 已受理后的异内容 | 已 accepted 或 primary 找到旧受理时，异内容 POST 只恢复原 receipt、replayed=true，本次正文未提交；目标清理后仍不重建；无受理证据的并发命令继续由目标域检查内容冲突 |
| C4 清理后恢复 | 邮件 retired 修复原 id 且不重发；通知响应丢失后目标到期清理，原 requestedAt 使旧键过期、不会创建第二条；contact 不自动换键或刷新时间 |
| C4 拒绝/投递失败 | 联系记录保留，new/handled 及原文不变；重新受理沿用键，已 accepted 的邮件投递重试走邮件领域 |
| C4 后续往来/已读 | 用户回信落邮件收件箱，通知阅读只改通知 receipt；不出现反馈回复路由或用户反馈历史 |
| 后台并发处理 | 两管理员旧 revision 不能互相覆盖；同目标重试不改处理者时间；用实际 D1 条件更新验证 |
| 认证与公开边界 | 未授权、已降权/封禁、team key、缺操作 scope 均在后台服务读业务数据前拒绝；伪 actor 不能授权或改变审计执行人；write-only 凭据可完成写操作；公共 JSON 不接 bearer、不进入公开 MCP；内部 admin 文档不泄露至公共 catalog |

实施顺序：共享校验/纯规则与新表 → C3 双入口 → 管理台查询/处理 → 相邻领域受理/查询可用后接 C4 → 按上表做局部 unit、D1 integration、实际用户路径验证，再由整合任务安排仓库规定检查。F1 由一位完整功能开发者实施；核心契约稳定后同人续 F2，公共 schema/迁移、配置、locale/导航/API 注册及隔离验证窗口由整合协调。真实外发/云资源/部署不在当前授权内，不操作用户 18788 与 root dist/.wrangler。

当前证据：统一隔离候选的 [feedback-flow integration](../../tests/integration/feedback-flow.test.ts) 原27项、清理/退役恢复增量2项、真实 mounted adminApp 两渠道适配2项均已通过，累计31个场景；后两轮各定向验证新增项并有意过滤已有通过项。正常路径使用真实 session/KV/D1/邮件与通知公开服务，只 fixture App Router 请求存储并对指定故障使用 spy。后台适配覆盖六路由、读/仅写权限、可信执行人、ISO 投影及原键回放。主控已核读 `/tmp/xsaas-communications-feedback-integration.log`、`/tmp/xsaas-communications-incremental-integration.log` 与 `/tmp/xsaas-communications-feedback-adapters.log`。不把受理证据等同云端邮件送达。

18794 冻结候选的 [反馈浏览器路径](../../apps/starter/tests/e2e/feedback-flow.test.ts) **4/4通过**：匿名无邮箱→后台处理/重开；原 session 与填写邮箱独立→历史未确认原键补写→显式新邮件联系；JSON 重放/伪身份拒绝；匿名/普通用户后台拒绝。主控核读 `/tmp/xsaas-communications-e2e-final.log`；同轮跨域communications2条及注册/验证/重置/邀请回归通过。首轮实际15通过、2条候选观察失败，原日志保留；发送记录改为实际下拉选择→URL→reload后通过（`/tmp/xsaas-communications-observers-retry.log`），主题等待实际启用、可填写及CSS动画结束后定向通过（`/tmp/xsaas-communications-theme-actionable.log`，1通过/1有意过滤），未降低4.5阈值。浅/暗色card、label、input对比度分别16.558/13.402，errors均为空，原始JSON与配对截图保存于候选 `tmp/e2e/`。共享owner确认没有产品缺陷或root补丁需求；17个选定场景经核心轮与定向复验均有通过证据，不伪称单轮17通过。

F1/F2及反馈主控任务已按本域完成条件关闭。候选build/typecheck/lint与相关回归通过不代表并行变化中的root或18788；fallow已执行但exit1，不能称audit通过；邮件本地受理/模拟不等于远端送达。整体整合及audit剩余报告归[实施整合](../../.controller/communications/tasks/implementation-integration.md)，不新增云操作、部署或扩大检查。

复用机制依据：[共享字段](../../packages/saas-server/src/contracts/schemas/fields.ts)、[校验与邮箱规范化](../../packages/saas-server/src/contracts/validation.ts)、[action 模式](../../packages/saas-vinext/src/actions/safe-action.ts)、[匿名挑战先例](../../packages/saas-server/src/modules/account/forgot-password.ts)、[KV 限流语义](../../packages/saas-cloudflare/src/runtime/rate-limit.ts)、[后台服务与 guard 分离](../../packages/saas-server/src/modules/account/administration/blocked-emails.ts)、[adminOperation](../../packages/saas-server/src/runtime/http/admin/operation.ts)、[错误映射](../../packages/saas-server/src/runtime/operation/errors.ts)、[统一配置](../../apps/starter/config/README.md)。这些已有机制不证明新增反馈能力已实现。
