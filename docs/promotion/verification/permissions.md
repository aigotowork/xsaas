---
schema: document
status: active
description: Promotion正常角色、scope、凭据audience与实时账号状态的验证矩阵和分层证据。
links: [../../../.controller/promotion/verification/permissions.md, ../surfaces.md, ../../../src/contracts/promotion-permissions.test.ts, ../../../src/utils/team-membership-permissions.test.ts, ../../../tests/integration/promotion-permissions.test.ts]
---

# Promotion 权限验证

> [文档地图](../../README.md) · [领域入口](README.md)

负责人 `guvuna`，领域主控保持 non-headless；本轮未创建子 Agent。依据[共同方法](../../../.controller/promotion/verification/controller.md)，仅维护本页、新权限契约/成员有效期单测与新 `promotion-permissions` 集成测试。总控 `zulupe` / `hazu` 安排 D1、全仓与浏览器检查窗口。

## 原生授权模型

| 维度 | 原生定义与不变量 |
| --- | --- |
| 客户身份 | [customer actor](../../../packages/saas-server/src/modules/promotion/customer/actor.ts)每次机器调用/变更读取实时账号与个人空间 owner membership；账号已验证、未停用，个人空间有有效系统 owner 成员关系。所选 shared workspace 不改变奖励受益人。 |
| 机器 scope | [public contract](../../../packages/saas-server/src/contracts/public/promotion.ts)的四个读取操作要求 `promotion:read`；签到领取、兑换要求 `promotion:write`。write 不隐含 read。 |
| 凭据 audience | 六个客户操作均为 `account`；[principal](../../../packages/saas-server/src/runtime/operation/principal.ts)中的 `personal` 表示账号级 audience，不是个人 workspace key。绑定个人或共享 workspace 的 key 都是 `team` audience；[凭据解析器](../../../packages/saas-cloudflare/src/runtime/kv-api-key.ts)也会移除其 account-only scopes。 |
| Staff | [admin contract](../../../packages/saas-server/src/contracts/admin/promotion.ts)和[admin guard](../../../packages/saas-server/src/modules/administration/admin-principal/README.md)独立于 public：账号级凭据、实时 admin 角色、精确 `admin:read` / `admin:write` 同时满足。活动预览虽然是 POST，仍要求 read。 |
| 服务层 | [admin facade](../../../packages/saas-server/src/modules/administration/promotion/service.ts)重新检查实时 staff；[customer facade](../../../packages/saas-server/src/modules/promotion/customer/service.ts)从认证身份派生个人空间。两者复用原生 campaign/claims/rewards/codes，不重建业务规则。 |
| 数据可见性 | 客户奖励、邀请与进度只属于本人；奖励响应不带 actor/target/workspace/request/source/provider-idempotency 等内部字段。Staff 奖励列表允许受控的 user filter，但奖励投影也不返回这些内部身份。 |
| 配置 | Promotion admission switch 仅控制新参与；历史读取独立于该开关和 Stripe billing 开关。关闭 admission 不撤销已经持久化的领取/奖励。 |

## PB-PERM-01：完整操作声明

[权限契约单测](../../../packages/saas-server/src/contracts/promotion-permissions.test.ts)为当前 6 个 public、25 个 admin 操作逐一列出预期 scope，并核对各自路径前缀。完整键集合断言会在新增操作未补权限预期时失败。

| 资源/动作 | 要求 |
| --- | --- |
| 客户总览、奖励、邀请、签到资格 | `promotion:read` + account audience + 有效个人 owner |
| 客户签到领取、权益码兑换 | `promotion:write` + account audience + 有效个人 owner |
| Staff 活动列表/详情/预览、码批次与码读取、奖励读取、资源 context/列表/详情 | 实时 admin + account audience + `admin:read` |
| Staff 活动创建/编辑/发布/状态、发码/禁码、奖励重试、资源 prepare/create/import/disable/sync/recover | 实时 admin + account audience + `admin:write` |

## PB-PERM-02：正常凭据访问矩阵

[D1 参数化测试](../../../tests/integration/promotion-permissions.test.ts)的每一行依次调用客户奖励读取、客户签到、staff 活动读取、staff 活动预览、staff 草稿创建。所有请求具有正常合法的输入结构；签到选择尚未配置的活动，在授权成功时明确得到业务结果 `not_found`，不把 HTTP 200 当作领取成功。

表中 R/W 分别为相应 surface 的 read/write scope；200 表示授权通过，401 是未认证，403 是缺少当前访问资格。

| 角色与凭据 | 客户读 | 客户写 | Staff 读 | Staff 预览 | Staff 写 |
| --- | --- | --- | --- | --- | --- |
| 匿名 | 401 | 401 | 401 | 401 | 401 |
| 客户 account，无 scope | 403 | 403 | 403 | 403 | 403 |
| 客户 account，public R | 200 | 403 | 403 | 403 | 403 |
| 客户 account，public W | 403 | 200 | 403 | 403 | 403 |
| 客户 account，public R+W | 200 | 200 | 403 | 403 | 403 |
| 客户个人 workspace key，`billing:read` | 403 | 403 | 403 | 403 | 403 |
| 客户 shared workspace key，`billing:read` | 403 | 403 | 403 | 403 | 403 |
| Admin account，仅 public R+W | 200 | 200 | 403 | 403 | 403 |
| Admin account，admin R | 403 | 403 | 200 | 200 | 403 |
| Admin account，admin W | 403 | 403 | 403 | 403 | 200 |
| Admin account，public R+W、admin R+W | 200 | 200 | 200 | 200 | 200 |

每行独立创建账号、个人空间与持久化 key。workspace key 使用正常 team scope，不构造不应签发的 admin/team 组合；这两行的运行结果同时包含 scope 与 audience 的收窄，不能单独证明某一个 guard。PB-PERM-01 的 account 声明及已有 actor 单测提供 audience 的独立证据。

预览前后 D1 草稿不变；被拒绝的创建不增草稿；允许创建只持久化对应 draft，未发布或启用。整行结束时领取与奖励表为空，因此拒绝路径及授权成功但业务对象不存在的签到都没有发奖副作用。各拒绝还核对 problem+json 的稳定状态与错误码。

## 状态 × 事件：迁移、终态与恢复的断言映射

权限状态由原生主体的状态组成，并不是只看 Promotion campaign：账号有验证、封禁和系统角色；membership 有激活和有效期；credential 有 audience、scope 和有效期/撤销事实。授权读取不创建状态迁移。scope/audience 只能收窄所属账号的当前权限；重新提升账号或恢复成员不能使已删除/到期的原凭据复活。

| 起始状态 × 事件 | 合法/拒绝与持久状态 | 真实断言位置 | 本轮执行层 |
| --- | --- | --- | --- |
| verified、active owner、live key × 读/写请求 | 精确 scope 通过；缺 scope、team audience、匿名拒绝，拒绝不发奖、不创建草稿 | PB-PERM-02 的各列状态、problem code、campaign/claim/reward D1 行 | 总控候选 D1/SDK 已执行通过，见下方日志 |
| verified/active owner × 撤销验证或停用成员 → 重复读写 → 恢复 | 同一 key 的访问 200→403；拒绝期间不靠旧 snapshot 获权；恢复后正常读取 | PB-PERM-03 的同一 client 读写 403 和恢复 200 | 总控候选 D1/SDK 已执行通过；状态写为隔离 fixture，非管理页面证据 |
| admin × 原生降级 → 再提升 | 角色变 user 且删除 internal key；再提升不恢复旧 key，另签新 key才可用 | PB-PERM-04：旧 key 401、D1 key 空、新 key 200 | 总控候选 D1/SDK 已执行通过 |
| active user × 原生封禁 → 解封 | 删除旧 key；账号恢复不复活旧凭据，新 key 可正常访问 | PB-PERM-05：封禁前后及解封后的同/异凭据，D1 key 空 | 总控候选 D1/SDK 已执行通过 |
| banned user × 提升 admin | 正常管理规则拒绝，角色不变；解封后可提升 | 既有 [admin-role-ban-invariant](../../../tests/integration/admin-role-ban-invariant.test.ts) 的 `a banned account cannot be promoted to admin` / `the same account can be promoted once it is unbanned` | 已有源审查，本轮未执行 |
| live key × 到期时钟推进 | `deadline−1ms` 有效；`deadline` 和 `deadline+1ms` 均过期；重复请求保持拒绝 | PB-PERM-07：同一 key/cache 200→401，D1 原行仍在且 expiry 不变；另签新 key 200、旧 key 仍 401 | 总控候选 D1/SDK 已执行通过；时钟固定，expiry 对齐 D1 秒精度 |
| active shared membership × 到期 → 显式延期 → 停用/重启 | 到期点失效、重复判断不复活；服务明确延期才恢复，停用优先于未来期限 | 新 [成员有效期单测](../../../packages/saas-vinext/src/utils/team-membership-permissions.test.ts) PB-PERM-08 调用原生 `isMembershipCurrentlyActive`，表格预期与顺序轨迹 | 纯函数已执行通过；不证明 D1 SQL/真实管理 mutation |
| active personal membership × 时间/临时期限 | 永久成员无期限有效；inactive 无效；personal owner 不能成为临时成员 | PB-PERM-08 的 personal 行及既有 [workspace-policy](../../../tests/integration/workspace-policy.test.ts) | pure 已通过；既有 D1 未执行 |
| banned × 重复正常封禁/清理恢复 | 不追加第二条 ban event；失败清理可被正式重复流程修复 | 既有 [user-ban](../../../tests/integration/user-ban.test.ts) 的 `re-banning an already banned account appends no event and sends nothing` / `a second ban repairs the session delete the first one failed`，核对 KV 与 D1 event | 已有源审查，本轮未执行；模拟清理失败不等于真实 provider 验收 |
| 同一 active user × 两次并行正常封禁 | D1 只提交一个首次封禁和一条 event；通知只接受一次 | 既有 `user-ban` 的 `two concurrent bans write exactly one event and one stamp`，并行结果、event、notice 和账号 stamp 均有断言 | 已有 D1 断言，本轮未执行，不能宣称并发接受通过 |
| 两个不同 principal × 并发请求上下文 | 每个上下文保持自己的身份，结束后清空 | 既有 [principal unit](../../../packages/saas-server/src/runtime/operation/principal.test.ts) 的 `keeps concurrent runs isolated from each other` | 已有 native unit 源审查，本轮未执行；不替代 D1 并发 |

时间边界的新补针对原生权限生命周期；校验预期来自“有效期不包含截止时刻”和“个人 owner 永久成员”的合同，不把 guard 的分支抄成另一套授权算法。PB-PERM-08 不 mock 数据库返回来证明 SQL，只调用原生纯 selector。

| 维度 | 处置与精确证据范围 |
| --- | --- |
| 次数/容量 | 权限访问没有累计领取次数；其 guard 是 scope 集合的空/有和精确 read/write。key 签发数量属账号凭据服务，既有 [api-key-service](../../../tests/integration/api-key-service.test.ts) 的 `the per-user cap is enforced and a revoked key frees its slot` 在 `MAX_API_KEYS_PER_USER` 后拒绝下一把，撤销/到期释放容量。已有 D1 源码，本轮未执行；本矩阵不重写上限。 |
| 无 scope 的数据与签发 | PB-PERM-02 直接建立无 scope 的隔离持久化 fixture，验证其不能访问；不声称普通创建接口允许空 scope。原生 `api-key-service` 的 `an empty or unknown scope set is refused before anything is written` 负责签发入口，本轮未执行。 |
| 同/异 key | PB-PERM-03 对同一 credential 验证实时状态；PB-PERM-04/05/07 对同一失效 credential 反复调用且不会复活，再用不同新 credential 验证恢复。不把 API key 与支付/领取的幂等 requestKey 混同。 |
| 业务 requestKey / 乱序支付 | 不属于权限 mutation 的输入合同；权限矩阵不验证同 requestKey 变参或支付乱序。PB-PERM-06 只核对实际 claim 中 requestKey 与原兑换命令一致；幂等资金/权益不变量沿原领域测试。 |
| 金额 | 权限 selector 不计算金额，金额边界不适用。合法权限不证明可消费余额或实际到账；PB-PERM-06 明确保持 reward pending。 |
| Billing/资源复用 | 原生 membership selector 同时服务 team 权限与 Billing；既有 [billing-platform-auth](../../../tests/integration/billing-platform-auth.test.ts) 有真实 facade 的 scope/audience/role/revocation/disabled 断言。本轮只新增共享原生 selector 的边界，未执行该 D1 文件，不能据 Promotion 的结果称 Billing 已验收。 |

## 状态与顺序场景

| 场景 | 前置与顺序 | 关键断言与边界 |
| --- | --- | --- |
| PB-PERM-03：实时账号/成员状态 | 已验证有效 owner 先用同一 account key 成功读取；分别撤销验证、停用个人 membership；再恢复。另有正常 shared membership 停用轨迹。 | 同一 key 对客户读取/写入都观察到 403；恢复后读取 200。shared membership 停用不影响仍有效的个人 Promotion 读取。账号验证/成员状态由隔离 D1 fixture 修改，证明服务实时读取，未宣称对应后台 UI 已操作。 |
| PB-PERM-04：正常 staff 角色变化 | 独立 operator 用生成 admin SDK 将另一个 staff 降级；再提升，最后签发新 fixture key。 | 降级的原生服务撤销 internal key，旧凭据变 401；提升不复活旧 key；新 key 可读取。D1 核对旧 internal key 已删除。实时 role guard 的独立行为另见既有 admin/actor 单测；本轨迹主要证明正式撤销流程。 |
| PB-PERM-05：正常封禁/解封 | 独立 operator 经生成 admin SDK 封禁普通客户，再解封；`sendEmail:false`，fixture 所有空间均无 Stripe subscription。 | 先验证旧 key 可用；封禁后旧 key 为 401，D1 key 被删除；解封不复活旧 key，新 key 可读取。不把直接写 `bannedAt`、保留凭据后复活的非正式流程当正常封禁模型。 |
| PB-PERM-06：真实发码/兑换/私有归属 | 原生 Catalog 选择可用于 Promotion 的固定包；staff SDK 创建/发布/启用活动并发一码；有个人和 shared 空间的客户用 public SDK 兑换；另一个客户独立读取。 | D1 按 rewardId 关联 claim，核对 actor、target、个人 workspace 和 requestKey；本人能看到原 reward，另一客户为空，staff user filter 找到同一 reward。非空 receipt/history 不含内部身份字段。 |
| PB-PERM-06：关闭新参与 | 上述领取持久化后关闭 admission；本人仍读取原奖励，由未曾兑换、具有 read/write scope 的独立客户提出新兑换。 | 新请求得到 `disabled`，原奖励 D1 行不变，独立客户的 claim/reward 均为空。避免已耗尽单人限额的原客户先得到 `limit_reached`。fixture 修后已通过总控真实 D1/SDK 定向复验；奖励仍为 pending，不宣称 Billing 已到账或 Stripe 已验收。 |
| PB-PERM-07：凭据有效期 | 同一 account key 先缓存，再在到期前一毫秒、到期点、后一毫秒调用注册 API；随后签发新 key。 | 到期前 200、到期起 401；旧行并未删除，新 key 可访问而旧 key仍不可用；claim/reward 保持空。 |
| PB-PERM-08：成员有效期 | shared 永久/有限期/停用、personal 永久/停用/不支持临时期限的声明式边界，以及到期/延期/停用/恢复顺序。 | 原生 pure selector 的布尔结果；不作为 SQL、API 或 UI 已验证证据。 |

PB-PERM-06 的活动时间为 fixture 服务端当前时间到次日，规则固定当前 Catalog package id/revision；claim/budget/codes 均有限。若 fork 没有任何能通过原生 `validateCampaignPackage` 的包，该场景显式 skip；其余权限矩阵和生命周期测试不依赖模板参考包或品牌值。

## 分层证据与缺口

| 层 | 源码/测试 | 本轮处置 |
| --- | --- | --- |
| 机器声明 | PB-PERM-01，两个原生 oRPC contract | 新补逐操作权限预期；仅小 unit 可在本域执行。 |
| 纯成员规则 | PB-PERM-08，原生 `isMembershipCurrentlyActive` | 新补并执行成员截止边界及恢复轨迹；不证明 D1/SQL。 |
| 真实 API / D1 / SDK | PB-PERM-02…07，两个生成 SDK → 注入 fetch → `apiApp` / `adminApiApp` → 原生认证与服务 → 真 D1/KV | 总控候选修后定向复验 18/18 通过，包含 PB-PERM-06。首轮失败和修复原因保留于执行记录。无 service、SDK 方法或 D1 mock；配置开关和 PB-PERM-07 时钟固定为 fixture 值。 |
| 服务授权 | 既有 [customer actor tests](../../../packages/saas-server/src/modules/promotion/customer/actor.test.ts)、[admin service tests](../../../packages/saas-server/src/modules/administration/promotion/service.test.ts)、[promotion-api](../../../tests/integration/promotion-api.test.ts) | 已有源码覆盖基础 actor/实时角色/own history；本轮未执行这些既有测试，也未修改它们。 |
| Server action | [客户 actions](../../../apps/starter/generated/actions/promotions.ts)、[staff actions](../../../apps/starter/generated/actions/admin-promotions.ts) | 已审查：共享 schema + 客户 facade；staff `requireAdmin` + admin facade。未新增或执行 Action transport 测试，API 结果不替代该证据。 |
| UI / RSC | [admin layout](../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/layout.tsx)、客户 Promotion 页面 | 已审查服务端入口；未执行浏览器。菜单显示与否不作为服务授权证据，UI 行为由 browser 领域窗口核对。 |
| OAuth / MCP | API 共用 principal 和原生 guard；既有 OAuth/provider/route-policy 测试 | 本轮未签发 OAuth token 或建 MCP 会话；不把 API-key 结果描述为 OAuth consent/provider/MCP 协议验收。 |
| 外部 provider / 并发 / 重放 | 上表明确区分同/异 credential、普通封禁重复/并发和业务 requestKey | 已有原生并发断言仅源审查，未执行。无 Stripe 真实写、漏洞复现或攻击输入。跨域到账、领取限额及原来源重放沿对应领域及总控场景维护。 |

## 执行记录

- 本域最新小 unit：`pnpm exec vitest run --config vitest.unit.config.ts packages/saas-vinext/src/utils/team-membership-permissions.test.ts packages/saas-server/src/contracts/promotion-permissions.test.ts` 已执行，2 文件通过，契约 32 + 成员规则 10 条断言通过，Vitest 总时长 6.76s（2026-11-01）。执行通过只支持这两层的具体断言，未覆盖整套权限状态机。
- 首轮候选 typecheck 曾因 SDK `response` 可缺失失败；root 已窄修为先区分无 HTTP response 的 transport failure，再检查成功/拒绝响应，未使用类型/非空断言。候选精确补丁已交总控；本域未重跑 typecheck，不把源修正当作检查已通过。
- D1 首轮总控候选日志：`/tmp/xsaas-promotion-final-validation-20261101/integration-2.log` 第 1157 行记录本文件 18 tests / 1 failed，耗时 1995ms；第 1916–1939 行保留 PB-PERM-06 的预期 `disabled`、实际 `limit_reached` 及调用位置。其余 17 例通过；失败场景已执行到关闭 admission 后的拒绝码断言，之前的 actor/target/workspace/响应字段断言没有失败，不把部分经过当作整个场景已通过。
- PB-PERM-06 根因是 fixture 前置：原客户已经用完 `maximumUserClaims:1`，更换 requestKey 不恢复单人资格；原生 `claims/service.ts` 的码资格检查会先返回限额拒绝。root 保留 `disabled` 预期，改由既有未兑换的独立客户、正常 write scope 发起新参与，并补其 D1 claim/reward 为空的断言；未修改产品授权规则或弱化原所有权断言。该 fixture 修复已进入候选并取得下述复验结果。
- D1 最新修后复验：总控在 `/tmp/xsaas-promotion-acceptance-20261101` 运行统一定向脚本，完整原始命令见 `/tmp/xsaas-promotion-final-validation-20261101/integration-repairs-1.log` 第 3 行；第 51 行记录 `promotion-permissions.test.ts (18 tests)` 全通过，耗时 1541ms，包含原先失败的 PB-PERM-06。本文件该轮无失败或跳过。同一 run 的其他领域仍有 3 个失败（总计 46 passed / 3 failed），不能据本域结果宣称整体接受通过。
- 全仓 lint/typecheck/unit、Vinext/build、E2E、fallow：本域未执行，由 `zulupe` / `hazu` 统一记录；未 apply 迁移、安装依赖、运行部署或真实 provider 写。
- 本域新增契约/成员规则及 D1/SDK 场景已取得上述执行证据；其余 UI、Action transport、OAuth/MCP、真实 provider 与全仓检查仍按各自范围记录，整体接受状态由总控维护。测试源码数、单测或本域 D1 通过均不代表全系统状态或端到端覆盖完备。
