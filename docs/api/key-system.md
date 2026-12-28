---
schema: document
description: API Key 的资源授权、契约、数据结构、生命周期及用户与平台管理界面设计和实现
---

# API Key 体系设计

> [文档地图](../README.md) · [领域入口](README.md)

使用目标、完整流程、授权判定表及逐项测试义务见[场景与测试设计](key-scenarios.md)。
场景预期先于测试绑定固定；绑定、执行证据和覆盖缺口由[场景验证任务](../../.controller/api-keys/tasks/scenario-verification.md)记录。

本文是基于 2026-11-01 工作区源码、已获用户授权实施的设计基线；“目标”不表示已经验收。实施边界和依赖关系见[Proposal](../../.controller/api-keys/proposal.md)、[Delivery](../../.controller/api-keys/delivery.md)和[各模块 Task](../../.controller/api-keys/controller.md)。具体实现与验证状态由这些执行记录维护。

现有架构入口：[API/MCP 内部机制](internals.md)、[扩展契约](extending.md)、[配置](../configuration.md)、[工作区模型](../identity/workspaces.md)、[平台后台](../admin-console/README.md)。精确的既有接口以链接的原生声明为准。

## 1. 建议与范围

采用常规的 **用户绑定凭证 + 显式资源 scope + 单工作区边界 + 当前业务权限校验**。保留现有 `resource:read` / `resource:write` 与 REST/MCP 共用授权机制，不引入通用策略语言、资源路径匹配或独立 ACL 服务。

用户授权的是“某个工作区内某类资源的操作”，例如团队 A 的 `members:read`；服务在每次操作时继续检查用户是否仍有团队 A 的相应权限。Key 不是登录会话，也不是拥有独立权限的团队机器人账号。

| 场景 | 使用者与结果 | 核心边界 |
| --- | --- | --- |
| 为自己的脚本创建凭证 | 用户创建账号范围 Key，选择需要的资源 | 能访问该账号本来可访问的对象；不会因此获得额外权限 |
| 把某个团队交给工具操作 | 有凭证管理权限的成员为单个工作区创建 Key | 固定 teamId；只能使用所选资源及其读写操作 |
| 工具接入 REST/MCP | 同一 Key 用于 API、SDK、CLI 或 MCP | 同一套授权；工具隐藏不是授权措施 |
| 替换或停止集成 | 用户创建替代 Key、更新工具、撤销旧 Key | 明文无法找回，撤销不可恢复 |
| 平台运维处理客户凭证 | 平台管理员查询元数据、定位归属并撤销 | 不查看明文，不冒充客户创建凭证 |
| 平台内部自动化 | 平台管理员创建自己的内部 Key | 独立管理员 scope 目录，且必须仍是管理员 |

第一阶段补齐总开关、资源矩阵、权限生效语义和凭证变更记录；平台增加跨客户的查询撤销入口。细化平台内部 scope、独立 service account、多团队授权、IP 白名单、自动轮换和独立 Key 配额策略留待具体产品需要时再做。

## 2. 实施基线与当前接线

以下为静态源码支持，不代表本次执行验证。

| 能力 | 当前支持与依据 | 本次设计对应 |
| --- | --- | --- |
| 资源 scope | [scopes.ts](../../packages/saas-server/src/runtime/operation/scopes.ts) 已有显式 scope 与账号专用标记 | 直接复用；补充资源化呈现 |
| 创建、列表、改权限、撤销 | [服务](../../packages/saas-server/src/modules/api-keys/api-keys.ts)、[公开契约](../../packages/saas-server/src/contracts/public/api-keys.ts) 已存在 | 保持 operationId 与 scope 名称稳定 |
| 团队边界 | Key 的 teamId、[principal](../../packages/saas-server/src/runtime/operation/principal.ts)、[团队权限入口](../../packages/saas-server/src/composition/teams/authority.ts) | 保持单团队限制和实时成员权限检查 |
| 不超出调用凭证的 scope | 创建和改权限共用服务校验 | 保留；有限期 API Key 签发时增加子 Key 期限上限 |
| 密钥保护 | [格式与生成](../../packages/saas-server/src/modules/api-keys/format.ts) 使用安全随机数；数据库只保存 hash、前缀及末尾提示 | 保留一次展示与不可找回 |
| 有效期与数量 | [常量](../../apps/starter/config/constants.ts) 限制名称、期限、用户与团队活跃 Key 数量；创建有 SQL 容量条件 | 复用，不复制新的限制常量 |
| 使用提示、限流 | [解析器](../../packages/saas-cloudflare/src/runtime/kv-api-key.ts) 节流更新 lastUsedAt；[限流](../../packages/saas-server/src/runtime/http/middleware/rate-limit.ts) 按凭证标识计数 | lastUsedAt 不能当完整访问日志 |
| 用户与团队页面 | `/settings/api-mcp` 和团队详情中的 `TeamApiKeys` | 整理成明确的资源授权和管理流程 |
| 平台内部凭证 | [管理员服务](../../packages/saas-server/src/modules/account/administration/api-keys.ts)、[独立目录](../../packages/saas-server/src/runtime/operation/admin-scopes.ts)、`/admin/api` | 与客户 Key 管理分开 |
| 平台处理客户凭证 | 用户详情和团队详情已有查看、撤销组件 | 增加统一查询入口，复用原有服务能力 |
| 运行时开关 | [配置契约](../../apps/starter/config/features/contracts.ts) 已接入 apiKeys，复用覆盖值、版本和历史 | 部署默认开启；运行覆盖可暂停或恢复 |
| 撤销记录 | [删除路径](../../packages/saas-server/src/modules/api-keys/delete-api-keys.ts) 原子记录事件并标记撤销，再删除 Key 行 | [独立事件表](../../packages/saas-server/src/modules/api-keys/storage/api-key-events-schema.ts) 保留显示快照和操作者 |

实施前认证读取 300 秒 KV 快照，与契约的“立即生效”承诺不一致。本次解析器改为以 D1 当前 Key 和账号状态决定认证；KV 快照仅保留兼容清理路径。即时生效的精确定义见第 8 节；源码接线不等同于已经完成真实 Worker 验收。

## 3. 参考方案与适配

本次实际读取以下资料。借鉴其职责和交互，不引入对应框架或托管服务。

| 参考 | 可借鉴之处 | 本项目选择 |
| --- | --- | --- |
| 开源 [Django REST Framework API Key](https://florimondmanca.github.io/djangorestframework-api-key/guide/) | 创建、识别前缀、一次展示、撤销；完整 Key 不存数据库 | 复用现有 Workers 实现，不引入 Python 依赖 |
| [GitHub fine-grained tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) | 凭证受所有者当前权限及选定资源共同限制；用户凭证与长期组织集成身份分开 | 用户绑定 Key；独立服务身份另行建模 |
| [Cloudflare API Tokens](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) | 先选择权限，再确定允许访问的资源范围 | 本项目只绑定一个 teamId，不复制复杂匹配条件 |
| [Stripe API Keys](https://docs.stripe.com/keys) | 受限资源授权、用途命名、过期、轮换、管理列表 | 资源读写矩阵；工具和 Agent 使用相同受限 Key |
| [Cloudflare KV 一致性](https://developers.cloudflare.com/kv/concepts/how-kv-works/) | 跨区域变更可延迟 60 秒或更久 | 权限状态不能只依赖 KV 快照 |

Cloudflare 的 Edit 包含读取等完整操作；本设计选择独立的 read/write，两者语义不同，不能直接照搬其权限级别。

## 4. 领域模型与授权规则

| 概念 | 含义 | 不代表什么 |
| --- | --- | --- |
| Resource | API 对象类别，如 members、billing | 某个具体成员 ID；URL 通配符 |
| Action | read 或 write | HTTP 方法的自动映射；POST 也可能是查询 |
| Scope | 某类资源的明确操作，如 members:read | 用户在该团队的业务角色 |
| Audience | 账号范围，或一个确定的 teamId | OAuth access token 的 aud 字段；资源类别 |
| Owner | Key 所依附的用户身份，即现有 userId | 永久独立于人员的团队服务账号 |
| Actor | 本次创建、编辑或撤销凭证的人或已授权凭证 | 被处理的 Key 的所有者 |

工作区包含 personal/shared 两类。个人工作区的 Key 仍应绑定该工作区 teamId；当前代码名为 `personal` 的凭证 audience 实际是“账号范围”，可能访问用户多个工作区，界面应明确写“账号范围”。

```text
允许操作 = API Key 功能开启
        ∧ 凭证存在、未撤销、未过期、所属账号可用
        ∧ 操作所需 scope 在 Key 的显式授权集合中
        ∧ 操作对象位于 Key 的 audience 内
        ∧ 所有者当前仍被业务服务允许执行该操作
```

这是“相交”的授权模型：Key 只能缩小权限，不能替用户授予权限。设置页面有权管理 Key，也不意味着持有人能执行每一种团队业务操作；最终仍由对应业务服务决定。

```mermaid
flowchart LR
    User[用户身份与当前业务权限] --> Key[API Key]
    Key --> Scope[显式资源 scope 集合]
    Key --> Audience[账号范围或单个工作区]
    Scope --> Check[共同约束每次操作]
    Audience --> Check
    User --> Check
    Operation[契约声明的 scope 与 audience] --> Check
```

授权规则：

- 默认没有资源权限，必须明确选择至少一个 scope。write 不自动包含 read；UI 可提供“读写”快捷操作，实际保存两个 scope。
- 资源类别精确匹配，不支持 `*`、正则、路径或通配继承。`teams:write` 不包含 `members:write`、`billing:write` 等其他类别。
- 同一资源授权覆盖 audience 内的该类对象。未来若有 `projects:read`，团队 A 的 Key 可读取 A 内本来允许用户读取的项目，不能读取 B 的项目。
- 创建后不允许修改所有者或 teamId；切换范围通过新建 Key 完成。read/write 之外的业务限制继续留在业务服务中。
- 新增资源或 scope 不自动加入已有 Key。“全部选择”只保存当时的显式集合，不能保存“永远全权”。
- 删除或停用的 scope 不再生效；资源名称和 scope 名称都是契约标识，不作为普通文案随意重命名。
- 列表、分页、批量操作和按对象 ID 读取都服从同一团队规则；先确定对象归属，再检查访问范围，不能仅相信调用者传入的 teamId。
- 管理 Key 的权限是独立资源 `api-keys:*`，默认不随“全部业务资源”勾选。允许机器签发时，新 Key 的 scope 不超出调用凭证；有限期父 API Key 签发的子 Key 必须设置期限，且不能晚于父 Key 到期。服务在签发时读取父 Key 当前存活状态与期限；OAuth 不套用 access token 短期到期时间。
- 团队成员移除后，其 Key 不能再操作该团队。若要求离职凭证永不随重新加入而恢复，移除路径还需撤销该用户在该团队签发的 Key；仅动态检查成员关系不足以保证这一点。

平台内部凭证沿用独立的 `admin:read` / `admin:write`，每次使用还必须满足当前管理员身份。这两个 scope 当前覆盖平台域，不能呈现为已经具备“按客户或平台资源细分”的授权。若将来需要按用户、账单、配置向不同平台 Agent 委派，再在独立管理员目录中设计对应 scope 与契约变更。

## 5. 资源配置如何落地

资源是随代码发布的能力目录；总开关是部署及运行时状态。管理员可以开关能力、分配已存在的资源权限，不能通过填一个资源名就在运行中创造可执行的新权限。

保留 [API_SCOPES](../../packages/saas-server/src/runtime/operation/scopes.ts) 为公开授权的唯一来源，使用已有 `apiScopeResource`、`apiScopeAction`、`scopesForAudience` 派生资源矩阵。需要标题、排序或敏感级别时，在该目录补元数据及翻译键；不在 config、页面、MCP 各维护一份资源列表。`apps/starter/config/` 继续负责功能开关，不重复拥有 scope 定义。

当前可展示的矩阵如下，实际操作范围以各 operation 的 audience 和业务校验为准：

| 资源 | read | write | 可授予的 Key 范围 |
| --- | --- | --- | --- |
| profile | 已有 | 已有 | 仅账号 |
| teams | 已有 | 已有 | 账号/单工作区；新建团队等账号操作仍拒绝团队 Key |
| members | 已有 | 已有 | 账号/单工作区 |
| invites | 无对应 scope | 已有 | 账号/单工作区 |
| billing | 已有 | 已有 | 账号/单工作区；write 以已公开的购买等操作为准 |
| promotion | 已有 | 已有 | 仅账号，按当前个人奖励/推荐契约 |
| api-keys | 已有 | 已有 | 仅账号，敏感的凭证管理资源 |

没有接口支撑的读或写不补空壳 scope；例如 invites 的 read 显示不适用。所谓“所有权限抽象成读写”是动作词汇固定，不要求每类资源都必须有两个动作。

派生给页面的资源项至少表达：资源 ID、翻译后的名称、已声明动作及其 scope、可用 audience、敏感提示。公开服务描述保持机器语言；展示文案由 en/es/zh catalog 提供。管理员目录仅在管理员授权后投影，不合并到公开目录或公开 OpenAPI。

业务模板新增资源时完成一个闭环：增加 scope → operation 明确声明 scope/audience → handler 调用原业务服务 → 生成 OpenAPI/SDK/CLI/MCP → 资源矩阵自动出现对应动作。原 [扩展流程](extending.md) 继续有效。

## 6. API Key 总开关

建议增加部署变量 `FEATURE_API_KEYS_ENABLED` 和运行时 feature key `apiKeys`。沿用现有继承/开/关、版本冲突、必填原因及变更历史。缺失部署变量时建议保留当前已开放的行为，即默认开启；需要默认关闭的产品在模板配置中明确设为 false。

总开关作用于公开和平台内部的所有 API Key，包括 REST/MCP；不会关闭浏览器登录和 OAuth。OAuth 即使持有 `api-keys:write`，也不能在关闭状态下创建 Key。

| 行为 | 开启 | 关闭 |
| --- | --- | --- |
| 创建 Key | 按原身份与授权规则 | 所有入口拒绝，包括 Server Action、REST、MCP、平台签发 |
| API Key 调用业务 | 按完整规则授权 | 公开/内部 REST 和每次 MCP 工具执行均拒绝 |
| 修改权限 | 按完整规则授权 | 禁止，避免关闭期间重新配置授权 |
| 查看及撤销已有 Key | 按原身份与授权规则 | 浏览器会话及原本被授权的 OAuth 管理调用仍可使用 |
| 浏览器、OAuth 的其他操作 | 原规则 | 原规则 |
| 已有 Key 数据 | 保留 | 保留；再次开启后，仍存活的 Key 可以恢复使用 |

关闭不是永久撤销。切换确认应明确“暂停使用，重新开启可恢复”，并可展示受影响活跃凭证数量。处理已泄露的 Key 应执行撤销。

开关读取失败时，不回退到默认开启：受保护的调用、签发及改权限返回可重试的服务不可用；管理员浏览器仍应能进入配置页面查看故障。前端隐藏创建按钮只是反馈，不替代服务端判断。平台管理员必须能以浏览器会话重新开启，不依赖已被关闭的管理员 Key。

## 7. 契约与模块边界

沿用现有主链：`publicOperation/adminOperation → REST → OpenAPI → SDK/CLI → MCP`。页面和 API 均调用同一个 `packages/saas-server/src/modules/api-keys/` 服务，不维护并行规则。

| 责任 | 原有位置与目标 |
| --- | --- |
| scope 与资源目录 | `packages/saas-server/src/runtime/operation/scopes.ts`；管理员目录独立 |
| 开关与审计 | `apps/starter/config/features/`；复用原 override store |
| 凭证生命周期 | `packages/saas-server/src/modules/api-keys/`；创建、改权限、撤销及事件 |
| 密钥解析与身份 | `packages/saas-cloudflare/src/runtime/kv-api-key.ts`、principal 解析入口 |
| 操作 scope/audience | 契约与 `packages/saas-server/src/runtime/http/runtime/operation.ts`；MCP 继续使用相同操作 |
| 业务对象权限 | 各业务服务及 `requireTeamPermission` |
| 平台跨客户处理 | 现有 admin 服务扩展查询与撤销；每次重新证明平台权限 |

### 已有公开接口

基础路径 `/api/v1`，保持以下 operationId、scope 和 audience：

| 方法与路径 | operationId | 授权与语义 |
| --- | --- | --- |
| `GET /api-keys?teamId=...` | listApiKeys | api-keys:read，account；省略 teamId 为账号 Key，有 teamId 需该团队管理权限 |
| `POST /api-keys` | createApiKey | api-keys:write，account；创建并仅此次返回 secret |
| `PATCH /api-keys/{keyId}` | updateApiKey | api-keys:write，account；完整替换 scopes，不做合并 |
| `DELETE /api-keys/{keyId}` | revokeApiKey | api-keys:write，account；终止凭证使用 |
| `GET /credential` | getCredential | 任意已认证 audience；识别调用凭证及其授权，不变成账号资料入口 |

创建输入以 [createApiKeySchema](../../packages/saas-server/src/modules/identity/schemas/api-key.schema.ts) 为准，例如：

```json
{
  "name": "客服报表 Agent",
  "teamId": "team_example",
  "scopes": ["members:read", "billing:read"],
  "expiresInDays": 90
}
```

省略 teamId 表示账号范围；省略 expiresInDays 当前表示不过期，不能无声地改成 90 天。新建表单建议默认选择 90 天，长期有效必须由用户显式选择。期限、名称和数组边界复用既有 schema 与常量。

创建结果 `{key, secret}`，普通列表或修改结果绝不包含 secret、keyHash。Key 现有摘要包括 id、name、keyPrefix、last4、scopes、teamId、createdAt、lastUsedAt、expiresAt；status/history 等新增字段须显式更新 schema，不能只在界面假定存在。

scope 是凭证被授予的上限，不等于已经枚举并保证了所有对象的业务有效权限；`GET /credential` 也应保持这个边界。资源目录可从服务器投影给页面，Agent 使用已有 OpenAPI 和 credential 查询，首版无需新增一个无 scope 的目录端点。

### 管理动作与错误语义

平台内部 Key 继续只由已登录管理员在浏览器创建，不增加可自行续命的 REST/MCP 签发入口。平台客户 Key 页面只查询、定位、撤销，不代理客户授权。

| 情况 | 结果 |
| --- | --- |
| 缺少或无效/撤销/过期的凭证 | 401，使用既有 problem+json 与认证规范 |
| 有效凭证缺 scope 或违反 audience | 403，提供调用者可操作的原因，不泄露别人的对象 |
| 无权管理某个 Key 或对象不存在 | 沿用现有 404 语义 |
| scope 不存在或不适合所选 audience | 沿用 INPUT_PARSE_ERROR；明确字段及可修正原因 |
| 数量上限或 API Key 功能关闭 | 复用 PRECONDITION_FAILED，增加可辨认的原因；不伪称密钥错误 |
| 限流 | 429 与现有重试/配额响应头 |
| 权威状态读取失败 | 503，不将存储故障当作无权限或空列表 |

关闭时，API Key 本身不能继续认证；对已通过浏览器/OAuth 身份发起的创建请求，返回功能关闭的前置条件错误。任何新稳定错误码或原因都需进入现有错误目录及相应文档，而不是另造一套响应结构。

已有 DELETE 对已删除 ID 再调用会返回 404；当前即此契约。管理页面可在明确属于本次重复撤销的情况下解释为“已不可用”，不把所有 404 当通用成功。若未来需要网络重试去重，应结合审计事件设计，而非悄悄修改既有语义。

## 8. 交互流程与生命周期

### 创建和首次交付

```mermaid
sequenceDiagram
    actor U as 用户
    participant UI as 账号或工作区设置
    participant S as Key 服务
    participant D as D1
    participant T as 工具或 Agent
    U->>UI: 新建：用途、资源读写、有效期
    UI->>S: 已验证输入及固定的工作区上下文
    S->>S: 开关、身份、audience、授权与容量检查
    S->>D: 原子保存 hash/授权及创建事件
    D-->>S: 提交成功
    S-->>UI: 摘要及仅此次返回的 secret
    UI-->>U: 一次展示，复制并确认保存
    U->>T: 在工具的凭证设置中保存 Key
    T->>S: Bearer Key 调用 REST/MCP
    S-->>T: 按实时授权返回业务结果
```

创建只需一个紧凑表单，无需多页向导。服务端决定所有者，不能接受表单自报 userId。团队入口固定 teamId；账号入口明确告知范围。切换 audience 后应重新投影可选资源并移除不适用的选择。

创建失败保留输入。创建成功只展示一次，并保留到用户确认关闭；不把 secret 放进 URL、日志、分析事件、浏览器持久状态或导出列表。展示区不能通过重新请求 Key 详情再次获取明文。

公开账号/团队创建后，列表刷新只在用户明确确认已保存 secret 后发出；确认前不刷新可能回退整页导航的列表。确认时先清除明文、关闭展示，再刷新安全元数据。刷新故障不得重复创建；恢复或重新载入后仅显示掩码。用户主动刷新或离开页面仍会丢失这次内存中的明文。

若服务端已提交但返回丢失，本次 Key 可能存在而用户未收到 secret；回到列表定位并撤销后重新创建，不提供“找回明文”。首版不因这个场景引入保存明文的重试缓存。

### 存储状态与可用性分开

```mermaid
stateDiagram-v2
    [*] --> Active: 创建提交
    Active --> Active: 修改授权
    Active --> Expired: 到达 expiresAt
    Active --> Revoked: 用户或平台撤销
    Expired --> Removed: 清理凭证记录
    Revoked --> Removed: 清理凭证记录
    Removed --> [*]
```

持久凭证状态为存活、过期、撤销/删除；无需新增 paused 数据库列。全局关闭、用户封禁、成员权限不足是派生的不可用原因，可能随外部状态恢复；不能与永久撤销混同。

| 事件 | 凭证及可见结果 |
| --- | --- |
| 修改 scopes | 同一 secret，授权集合整体替换；页面显示保存后的准确集合 |
| 过期 | 请求时直接校验，不等清理任务运行才拒绝 |
| 撤销 | 不恢复旧 secret；变更事件在 Key 行删除后仍可查询 |
| 总开关关闭/开启 | 未删除存活 Key；关闭期间暂停，开启后可恢复 |
| 成员权限变化 | 下一次业务授权按当前角色；扩大角色不会添加 Key 原本没有的 scope |
| 成员移除 | 当下失去团队访问；需要永久终止则同步走 Key 撤销策略 |
| 账号封禁/删除 | 停止其凭证使用；封禁解除不恢复已撤销 Key |
| 平台管理员降级 | 内部调用被当前角色检查拒绝，并清理其内部凭证 |

轮换首版复用已有操作：创建新 Key → 更新工具 → 确认工具已切换 → 撤销旧 Key。系统不替用户判断外部工具是否更新。容量已满时明确拒绝创建，提示清理不用的 Key；不先自动撤销当前仍在工作的旧 Key。自动重叠期、独立 rotate 接口和满容量原子替换暂不引入。

### 每次请求的授权目标

```mermaid
flowchart TD
    Request[REST 请求或一次 MCP 工具调用] --> Credential[解析凭证类型]
    Credential --> Key{是 API Key?}
    Key -->|是| Feature[检查 API Key 总开关]
    Feature --> Live[主库读取当前 Key 与账号可用状态]
    Live --> Principal[以当前授权建立 principal]
    Key -->|OAuth| OAuth[现有 OAuth 校验]
    OAuth --> Principal
    Principal --> Guard[契约 scope 和 audience 校验]
    Guard --> Service[业务服务检查对象归属及当前权限]
    Service --> Result[执行并返回结果]
```

建议第一阶段以现有 D1 primary 读取为权威，Key 存活状态、scopes、到期时间和所有者可用性每次请求核对；KV 只缓存不决定这些权限的资料。复用 [主库入口](../../packages/saas-cloudflare/src/database/index.ts)，避免新建一致性基础设施。性能成本尚未测量，不能宣称“无性能影响”。

“撤销或改权限完成后立即生效”的精确定义：该变更提交完成以后开始鉴权的请求使用新状态；已获准执行的在途请求不承诺取消。MCP 长连接的每次工具调用均应重查，不只在建连时检查；provider props、继承的 principal 和直连 Header 都不能绕过这一规则。

若后续容量要求选择 KV 快照模式，必须作为明确的有延迟授权策略，并同步修改契约与界面承诺；不能一边缓存安全状态，一边承诺严格即时失效。不可仅以一次 KV delete 推导全球强一致。

## 9. 数据与审计

继续使用现有 api_key 表，无需为简单 scope 集合建立通用 ACL、policy、resource_pattern 多表。复用 userId、teamId、keyHash、scopes、expiresAt 等字段；不增加明文列。

### 9.1 规范数据结构

以下是实现边界的规范结构。字段名称沿用现有 Drizzle schema 的 camelCase；实际 transport DTO
仍由对应 Zod schema 定义，不能直接把数据库行扩散到 API 或客户端。

```ts
interface ApiKeyRecord {
  id: string;
  userId: string;
  teamId: string | null;        // null = account audience; otherwise exactly one team
  name: string;
  keyHash: string;              // server-only, never in DTO or audit projection
  keyPrefix: string;
  last4: string;
  scopes: string[];             // explicit catalog names, not a wildcard or policy expression
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;      // usage hint, not an audit log
}

interface ApiKeySummary {
  id: string;
  name: string;
  keyPrefix: string;
  last4: string;
  scopes: ApiScope[];
  teamId: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

interface ApiKeyAuditEvent {
  id: string;
  keyId: string;
  userId: string;
  teamId: string | null;
  keyName: string;
  keyPrefix: string;
  last4: string;
  keyCreatedAt: string;
  keyExpiresAt: string | null;
  actorKind: "user" | "api-key" | "admin" | "system";
  actorId: string | null;
  event: "created" | "scopes-updated" | "revoked" | "expired";
  beforeScopes: string[] | null;
  afterScopes: string[] | null;
  reason: string | null;
  occurredAt: string;
}

interface ApiKeyFeatureState {
  key: "apiKeys";
  defaultValue: boolean;
  overrideValue: boolean | null;
  requested: boolean;
  enabled: boolean;
  revision: number;
  updatedAt: string | null;
  updatedByUserId: string | null;
}
```

`ApiKeyRecord` is persistence-only. `ApiKeySummary` is the owner/admin-safe projection and never carries
`keyHash` or `secret`. `ApiKeyAuditEvent` is append-only and keeps the minimal non-sensitive display
snapshot needed after physical key deletion; it deliberately keeps identifiers nullable at the storage
boundary when the related key/user/team can later be removed. The event's original values remain
available for investigation. `ApiKeyFeatureState` follows the existing runtime feature contract,
including deployment readiness and optimistic revision state. No API may accept `userId`, `actorId`, or
`keyHash` from a normal user form.

### 9.2 Consistency boundary

The D1 batch for each mutation is the durable boundary:

```text
create:  insert api_key + insert created event
update:  update api_key scopes + insert scopes-updated event
revoke:  stamp/delete api_key + insert revoked event
```

The implementation may retain a tombstone or perform the existing cleanup delete, but the audit event
must be committed before the row disappears. KV deletion, cache refresh, UI revalidation and usage-hint
writes are post-commit effects and each has independent failure handling. A failed post-commit effect
must be observable and must not cause the committed mutation to be reported as absent.

凭证操作历史是新增的独立事实，需要至少记录：事件 ID、keyId、凭证类别、所有者 ID、teamId、操作者类型与 ID、事件类型、变更前后 scopes、发生时间；平台撤销还记录原因。显示标识可保留名称/前缀/末尾提示，不能保存完整 secret 或 keyHash。操作者类型为用户或机器时应能区分，不能把用户身份等同于实际发起操作的 Key。

创建、权限修改、撤销的业务变更及其审计事件使用同一个 D1 batch；已有 Key 行被删除或用户被删除时，事件不能被级联清除。缓存清理和页面刷新是提交后的独立效果，不能因这些效果失败把已经提交的写操作报告为“完全没有发生”。

审计从本次能力启用后的操作开始记录；此前已物理删除的凭证及其操作事实无法补回。迁移不伪造历史事件。

过期是时间推导状态，不要求每个过期瞬间产生一条事件；历史可根据创建时的期限展示。lastUsedAt 仍只是节流的使用提示；逐次请求审计若产品确有要求，另定数据量、隐私与保留策略。

若引入历史保留期，必须同时有清理既有超期事件的 sweep；不得仅在新写入时截断。实际保留天数待产品确定，不在这次设计中随意承诺。数据库变化必须走项目的 migration 生成和全量 SQL/snapshot 审查，不手写迁移。

## 10. 用户管理界面

沿用用户端 Shadcn/Base UI 与已有登录后的布局。所有地址省略 locale 前缀，实际导航继续由 i18n navigation 生成。

| 入口 | 页面职责 | 主要区域 |
| --- | --- | --- |
| `/settings/api-mcp` | 管理账号范围 Key 和工具连接 | API Keys / 已连接应用 / MCP 接入三个清楚的本地分区；保留现有入口 |
| `/dashboard/teams/[teamSlug]` 的 API Keys 区域 | 管理当前工作区 Key | 固定工作区身份、列表、新建和资源授权；先复用已有区域，无需新增独立路由 |

桌面布局示意，内容为结构示例，不是实际已渲染的原型：

```text
既有设置导航 │ API Keys                         [新建 Key]
             │ 范围：账号 / 当前工作区 · 功能状态 · 文档入口
             │ 名称/提示         资源权限        最近使用  到期   操作
             │ 报表 Agent …x4k2  成员读、账单读   …        …      ⋯
             │ 发布工具 …q2s7    项目读写        …        …      ⋯
             │ [选中凭证：完整权限、创建时间、使用状态和历史]
```

示例中的“项目”是下游产品资源示意，当前模板未声明该 scope，真实页面不能展示它。

列表优先显示名称、掩码提示、范围、可展开资源摘要、到期与最近使用；编辑和撤销在本行完成。Key 数量现有上限较小，用户端不增加无必要的复杂筛选；历史与完整 scope 通过行展开或详情面板披露。

新建表单的布局与状态：

```text
名称： [客服报表 Agent                  ]
范围： 当前工作区 A（团队入口固定）

资源                    读取       写入
团队                    [ ]        [ ]
成员                    [✓]        [ ]
邀请                    不适用     [ ]
账单                    [✓]        [ ]
[敏感权限：凭证管理，仅账号范围可用]

有效期： [90 天 ▾]                  [取消] [创建]
```

账号/团队范围决定可选资源，不能把一个注定被拒绝的账号专用 scope 留给团队用户勾选。敏感授权的后果在对应行附近说明，不用全页长提示替代字段语义。

创建后在同一个对话框进入一次展示状态，显示用途、范围和权限摘要，提供复制及“已保存”关闭动作。编辑权限复用同一个资源矩阵，保存前展示增减差异。撤销确认展示凭证名称和受影响的工具用途；提交错误留在对话框，不清空选择、不提前关闭。

公开账号/团队 Key 的列表刷新在用户确认“已保存”后执行。确认前保持一次展示的内存状态，
不触发可能在网络失败时回退为整页导航的刷新；确认后清除明文，再刷新列表。刷新失败不重复创建，
用户重新载入只能看到掩码。此规则不承诺用户主动刷新或离开页面后仍能恢复明文。

关闭功能时保留元数据列表和撤销，显示“平台已暂停 API Key”，禁用创建及改权限。空列表显示创建入口；读取失败显示错误与重试，不能显示成没有 Key。权限不足与平台关闭使用不同状态。

窄屏使用名称/范围/权限摘要/状态的紧凑行，操作在本行菜单，完整内容使用全屏 Sheet；资源矩阵仍紧邻动作。保留键盘访问、控件名称、明暗主题；复制成功提供本地反馈。

## 11. 平台管理界面

平台后台当前使用 Ant Design 与共享 AdminPage，设计沿用它；不把用户端的 Shadcn 控件直接拼入平台页，也不再创建新的全站根 layout。

| 入口 | 主要使用者与任务 | 功能结构 |
| --- | --- | --- |
| `/admin/config` → 功能开关 → API Key | 平台运营开启/暂停能力 | 当前状态、部署默认、运行覆盖、修改原因、版本冲突、历史；不展示密钥值 |
| `/admin/api-keys` | 平台支持定位并撤销客户凭证 | 查询栏 → 凭证表 → 详情 Drawer → 撤销原因/确认 → 保留结果 |
| `/admin/users/[userId]` 的凭证区域 | 从用户处理访问问题 | 保留原 Key 列表与撤销，进入统一列表时携带用户过滤条件 |
| `/admin/teams/[teamId]` 的凭证区域 | 从工作区处理访问问题 | 保留团队列表与撤销，进入统一列表时携带团队过滤条件 |
| `/admin/api` | 当前管理员管理自己的内部集成 | 自己的内部 Key、OAuth 授权、内部 API/MCP 文档；明确与客户 Key 管理不同 |

内部 Key 与用户 Key 使用同一交付规则：创建成功后保留本次明文，确认保存前不刷新列表，
Escape、关闭按钮和遮罩不得丢弃未保存密钥。用户确认保存后才关闭、清除明文并刷新元数据；
后置刷新失败不能改变已提交事实，重载只返回掩码。草稿仍可取消，复制失败仍可重试或手动保存。

客户凭证工作台示意：

```text
API Keys                        功能：开启     [前往配置]
[名称/Key 提示查询] [所有者 ID] [工作区 ID] [状态]       [重置]
名称/提示 │ 所有者 │ 工作区/账号范围 │ 权限摘要 │ 最近使用 │ 到期 │ 操作
……
分页与结果数量
                      详情 Drawer：归属 → 完整授权 → 变更记录 → 撤销
```

全局查询使用真实服务端分页及受约束的 URL 查询参数，区分用户拥有的 Key 与绑定团队的 Key，不能根据团队名字或名称前缀推断所有权。客户工作台只投影公开 scope 的 Key；管理员自己的内部 Key 继续在 `/admin/api` 管理。

“已撤销/已过期历史”来自独立审计投影，不假装现有存活列表能返回这些记录。第一阶段若尚未交付历史查询，就不展示一个不能工作的历史筛选项。禁止提供查看明文、导出完整 Key、代客户扩大权限或恢复已撤销 Key 的操作。

当前源码已接通当前 Key 与历史两个页签：列表使用服务端分页，审计 Drawer 每页 20 条；历史保留名称、前缀、末尾提示、归属和期限。历史最近使用时间显示未知，不把快照中没有的事实补成真实使用记录。用户和团队详情中的原撤销入口也经过同一原因校验、当前管理员验证与审计服务；平台菜单、配置卡片及详情页均可进入工作台。

平台撤销需原因，成功结果留在页面并刷新对应用户/团队视图；失败保留原因和对象。配置页面负责全局开关，不把任意资源定义编辑器塞进凭证工作台。

页面层先授权，再获取数据；列表、详情、历史使用边界清楚的服务投影。布局仅负责查询区、结果区和详情区位置，读取与写操作留在业务 Block；局部异步区使用现有 Suspense 方式，避免整个后台布局被一次 Key 读取阻塞。

## 12. 落地顺序与验证边界

| 顺序 | 交付结果 | 完成判断 |
| --- | --- | --- |
| 1 | 确定开关范围、即时生效语义、用户绑定模型 | 本文关键规则被选定，契约和页面不再各自解释 |
| 2 | 总开关与权威状态读取 | 所有签发、改权限、公开/内部 REST/MCP 路径使用同一规则 |
| 3 | 资源矩阵及一次交付流程 | 复用 scope catalog、服务及 schema；用户和团队流程完整 |
| 4 | 凭证变更记录及平台客户查询 | 审计与 mutation 原子提交，平台可定位、撤销并返回原上下文 |
| 5 | 文档、生成消费者及对应检查 | 实际变更的契约、错误说明、SDK/CLI/MCP 和页面一致 |

实施验证重点是纯授权 selector、真实 D1 的原子写/容量和事件持久性、总开关在各入口的执行，以及页面的创建/一次展示/改权限/撤销完整路径。将权限模型中预期拒绝的决策作为业务规则断言。

用户已授权实施；运行基础、公开契约、用户/团队界面、平台界面与质量检查分别由独立 Agent 推进。当前源码和定向证据见[交付记录](../../.controller/api-keys/delivery.md)，全局检查与真实 Worker/浏览器验收由[接受任务](../../.controller/api-keys/tasks/acceptance.md)统一记录；未执行的检查不视为通过。生成消费者只通过仓库生成命令更新。

初次功能交付的五个实现任务已交接，单个新增迁移为 `20261102012718_api_key_events`，只增加事件表及四个索引；平台数据库字典同步登记所有字段及三语说明。该轮隔离验收完成全量单元测试 5384 项、lint、TypeScript、Vinext 和桌面/窄屏组件浏览器 20 项。完整集成首跑的三个旧夹具文件已修正，定向复验 84 项通过，其他 86 个文件的通过证据保留；没有重复运行完整 89 文件套件。

API Key 独立端到端验收通过 9 项，当前部署开启导致的“部署默认关闭”用例条件跳过 1 项。实际验证账号/团队授权、REST/MCP 变更与失效、返回丢失恢复、到期、三语窄屏、平台分页与原因审计，以及开关暂停/恢复/继承和版本冲突。20 张桌面/窄屏、明暗主题截图已生成，五个主要界面的代表截图已查看。全仓端到端首跑的其他模块仍有 8 项失败，不能据此宣称整个仓库验收全绿；最终静态审计结果和完整命令、时间、证据路径由[接受任务](../../.controller/api-keys/tasks/acceptance.md)保留。迁移只在隔离测试数据库中应用。

初次功能验收的 `fallow audit` 以退出码 1 报告全仓 29 项代码/结构问题、200 项复杂度提示、55 组重复和 144 项变更风险；当时移除了两条失效忽略注释，未隐藏其余结果。本域工作台、审计行及凭证列表的复杂度也包含在维护债务中，功能验收通过不代表静态质量检查全绿。

用户要求继续补齐后的当前支持见[场景核对](../../.controller/api-keys/tasks/scenario-verification.md)：
35项义务逐项连接到契约与测试；先固定场景，再写用例，执行失败后才诊断。真实D1集成最终
214项通过（分轮合并），组件28项、实际CLI消费4项通过。14个端到端声明场景在默认true/false
及内部入口的适用配置分别执行通过；默认值场景运行两种配置，共15个跨配置实例，不是单轮
整文件或全仓E2E全绿。实际失败推动了用户/团队与内部创建入口的修复：确认保存前保留明文，
确认后才刷新，禁止刷新故障提前丢失一次secret。

三个生产文件修复后完整单元检查483文件、5392项通过，保留24项原配置跳过；lint、类型、
Vinext及实际预览构建通过。补齐轮最终 `fallow audit` 仍为exit 1：29项代码/结构问题、
200项复杂度、57组重复、144项变更风险。验证仅覆盖隔离候选及所选同步文件，不代表共享
工作区其他并行变更已通过；无生产部署或共享数据库迁移。

仍需产品选择、但不阻塞本次设计结论的事项：是否对长期有效 Key 制定强制到期策略、成员重新加入是否允许未撤销 Key 恢复、审计保留期限，以及未来是否确需脱离个人生命周期的 service account。第一阶段默认沿用用户绑定、显式有效期选择和当前成员权限约束。


## 工程结构与契约归属

精确字段与调用签名以原生声明为准；不在文档再维护一套 schema。内部模块依赖原生能力接口；应用层调用工厂注入存储、权限和时钟，不增加转发 facade 或依赖注入容器。

| 职责 | 原生入口 | 边界 |
| --- | --- | --- |
| 公开机器契约 | `packages/saas-server/src/contracts/public/api-keys.ts`、`packages/saas-server/src/modules/api/schemas/api-keys.schema.ts` | 同一契约派生 REST/MCP/SDK/CLI 及 `apps/starter/generated/actions/api-keys.ts`；mutation DTO 的时间为 ISO 字符串 |
| 服务与读取模型 | `packages/saas-server/src/modules/api-keys/api-keys.ts`、`contracts.ts` | 服务统一持有签发、容量、改权限与撤销规则；客户端安全摘要使用 Date，不与传输 DTO 混用 |
| 功能可用性 | `packages/saas-server/src/composition/identity/api-key-availability.ts`、`packages/saas-server/src/modules/api-keys/feature.ts` | 前者缓存页面展示状态供账号/团队/平台共用；后者是机器与写入的严格 guard，展示失败不能放行 |
| 平台自有内部凭证 | `packages/saas-server/src/modules/account/administration/api-keys.ts` | 独立内部 scope、浏览器管理员入口；角色降级清理仍走共享删除服务 |
| 平台客户凭证 | `packages/saas-server/src/modules/account/administration/api-keys.ts`、`packages/saas-server/src/modules/account/administration/contracts.ts` | 客户查询、历史、审计、带原因撤销；与内部 Key 保持分离 |
| 平台共享边界 | `packages/saas-server/src/composition/identity/index.ts`、`packages/saas-server/src/modules/api-keys/adapters/customer-scope.ts` | 当前 Cookie 管理员校验、公有 scope SQL 谓词各只有一份，详情查询与工作台共用 |
| 用户界面 | `apps/starter/host/src/app/[locale]/(app)/_components/api-access/api-keys/{creation,permissions,management}/` | 创建/一次明文交付、资源授权、列表行/撤销分别归属；manager只组合区块 |
| 后台界面 | `admin/api-keys/_components/`、`admin/_components/api-keys/` | 工作台组合筛选、结果、审计；工作台/用户/团队共用撤销表单和生成的 `revokeCustomerApiKeyAction`；原生绑定位于 `packages/saas-vinext/src/actions/operations/administration/credentials/customer.ts` |

```mermaid
flowchart LR
  Contract[公开 API Key 契约] --> Browser[生成的浏览器 Actions]
  Contract --> Machine[REST / MCP / SDK / CLI]
  Browser --> Runtime[契约绑定的运行时 handler]
  Machine --> Runtime
  Runtime --> Service[API Key 领域服务]
  AdminUI[平台三个客户管理入口] --> Revoke[共享撤销表单 / Action]
  Revoke --> AdminBinding[平台浏览器契约 / 原生绑定]
  AdminBinding -->|注入 adminKeys| Customer[客户 Key 服务]
  Customer --> Delete[共享撤销与审计服务]
  Service --> Delete
  Service --> Store[D1 Key / 事件]
  Delete --> Store
```

平台撤销只有明确的 `data.success` 才关闭并刷新；失败保留目标与原因，pending阻止重复提交。三个入口只提供目标归属与成功后的本页刷新，不各自解析 Action 的未知返回形状。
后台团队组件/服务明确命名为 `AdminTeamApiKeys` / `listAdminTeamApiKeys`，避免与用户团队入口混淆。
本次整理不改变 operationId、scope、权限语义、持久化结构和功能范围；验证结果见[工程整理任务](../../.controller/api-keys/tasks/engineering-cleanup.md)。
