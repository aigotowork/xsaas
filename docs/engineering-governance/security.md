---
schema: document
description: 授权治理的原生权威、现有覆盖和独立跨租户拒绝场景
---

# 授权与数据暴露

> [文档地图](../README.md) · [领域入口](README.md)

本主题属于[工程治理](README.md)，本轮范围及执行记录见[安全 Task](../../.controller/engineering-governance/tasks/security.md)。业务语义仍由[API/MCP 授权边界](../api/internals.md#scope-and-audience-where-the-check-goes)、[workspace 领域模型](../identity/workspaces.md)和原生 service/guard 拥有；治理检查不维护第二份权限判断。

## 授权模型与独立预期

认证回答调用者是谁；transport scope/audience 限制操作入口；live membership/permission 限制租户权限；资源查询/写条件还必须把目标资源限定在已授权 tenant。前面任一层存在，均不能证明后面一层成立。

本轮选择已授权 A 的 owner 提交 `teamId=A, invitationId=B.invitation.id`。独立业务预期来自 tenant isolation：授权 A 不允许撤销 B 的 invitation。测试固定要求 `NOT_FOUND`、两个 tenant 的相关持久行逐字段不变，再要求合法撤销 A 自己的 invitation 成功；不根据 `apiOperation` metadata、`SYSTEM_ROLE_PERMISSIONS`、被测 SQL 或 resolver 的返回值生成预期。`TEAM_PERMISSIONS.INVITE_MEMBERS` 仅标识被调用的真实权限入口，未被用来计算期待结果。

权威执行链为原生 OAuth principal → `getCurrentSession`/`requireVerifiedEmail` → `requireTeamPermission` → live D1 membership/role → `revokeTeamInvitation` → D1。测试直接建立 principal，只跳过 OAuth HTTP/token exchange；不 mock 认证桥接、team guard、service 或数据库，也不调用正在改动的 API key mint/resolve。

## 覆盖盘点

以下是已有源码的覆盖定义盘点，不表示本轮重新执行这些 suite。

| 风险/不变量 | 原生测试 | 已有范围与能力边界 |
| --- | --- | --- |
| public policy 遗漏、guard 顺序和显式例外 | [api-route-policy](../../tests/integration/api-route-policy.test.ts) | mounted operation 声明、guard 先于 validator、scope catalog audience 一致；静态表完整不等于资源授权正确 |
| OpenAPI security、null scope | [api-openapi-spec](../../tests/integration/api-openapi-spec.test.ts) | 配合 route-table 固定 `getCredential` 为唯一 `scope: null`、GET、`audience: any`；不新增 unscoped 例外 |
| 缺 scope、scope 不替代团队权限、跨 audience | [api-routes](../../tests/integration/api-routes.test.ts) | 真实 D1/KV 和 HTTP bearer；已有 other-team 矩阵没有把授权 team 与 foreign invitation ID 混合撤销 |
| internal/public 表和 scope 隔离 | [admin-api-route-policy](../../tests/integration/admin-api-route-policy.test.ts) | 独立 admin catalog/route table；不由 public 检查冒充 admin 业务授权覆盖 |
| audience 及 membership 原生规则 | [team-auth](../../packages/saas-vinext/src/utils/team-auth.test.ts)、[team-membership-permissions](../../packages/saas-vinext/src/utils/team-membership-permissions.test.ts) | probe/gate、失效/过期 shared membership 和 personal membership 不可到期；不据此声明 custom role 资源权限或每个操作的真实 D1 覆盖 |
| invitation 同租户权限和生命周期 | [team-invitation-lifecycle](../../tests/integration/team-invitation-lifecycle.test.ts) | member 拒绝、owner 撤销和 token 失效、重邀；未覆盖 A 授权上下文混入 B invitation ID |
| workspace 模式及 durable owner | [workspace-policy](../../tests/integration/workspace-policy.test.ts) | personal 非法 membership、owner 权限、禁用新协作、历史 shared invitation 撤销 |
| invitation PII | [team-members](../../packages/saas-server/src/modules/teams/tests/members.test.ts) | 无 `INVITE_MEMBERS` 时不查询/返回 pending invitations；此处未重新执行真实 D1 PII 场景 |
| 本轮补充：授权 tenant 与资源归属错配 | [governance-authorization](../../tests/integration/governance-authorization.test.ts) | 真实 guard/service/D1、foreign target 拒绝、相关状态不变、own target 成功；详见规则 |

不把显式 `scope: null` 当成缺失 scope；不把 guard 的导入、函数名或存在性当成资源授权证明。本轮没有增加 AST 存在性扫描或平行策略集合。

## governance/authorization-invitation-tenant

- 原因：只检查 path 上的 team 权限仍可能让合法 A owner 用猜到的 B invitation ID 删除另一 tenant 的资源，属于对象级越权。
- 原理：两个不同 owner 的真实 shared tenant 各有同一 invitee email 的 pending invitation；原生 A audience principal 通过 A 的 live permission guard 后，A+foreign ID 必须拒绝；比较两 tenant 的 invitation、membership、team 全字段快照，再要求 own invitation 撤销成功。
- 覆盖：真实本地 D1 migration、Drizzle、原生 auth principal 桥接、team membership/permission guard、service 删除条件和 `NOT_FOUND`；固定非空 fixture 和 own success control，避免全拒绝或空扫描通过。
- 限制：仅此 service/资源归属场景，不证明全仓授权、OAuth 认证/consent/token 生命周期、HTTP status 映射、scope 缺失、其他 tenant 资源、并发/TOCTOU、PII 输出或生产 D1 read replica 行为；快照范围仅两个 fixture tenant 的三张相关表。
- 修复：保留 `revokeTeamInvitation` 的真实 team permission gate，并在同一删除操作中约束 invitation ID、已授权 team ID 和 pending 状态；在业务拥有者路径修复后重跑此单文件，不以吞异常、放宽预期或额外删除补偿。
- 例外：无 suppress/skip；fixture 直接建立既存 shared tenant，不依赖可创建新共享团队或多 seat plan。personal mode 仍允许撤销历史 shared invitation，所以功能关闭不能用作跳过此不变量的理由；本轮实际只运行仓库当前 teams 配置。
- 验证：2026-11-02 执行 `pnpm run test:integration tests/integration/governance-authorization.test.ts --maxWorkers=1`，Vitest 4.1.11，1 文件/1 测试通过（测试 951ms，suite 20.76s）；真实 D1 且无 auth/guard/service mocks。新文件的 `oxlint --type-aware` 退出 0；完整命令及环境告警见 Task，未运行全仓检查。
- 移除：只有 invitation 撤销能力移除，或原生领域 suite 已包含同等独立 oracle、foreign refusal/无状态改变及合法成功 control 并由其拥有者接收后，才移除治理用例；不因 AST 检测到 guard 或现有 policy matrix 通过而移除。

### 接线与严重性

稳定 ID 是测试名和此 heading 的 `governance/authorization-invitation-tenant`。建议严重性为阻断 `error`：发生跨 tenant 删除或错误拒绝时单文件 Vitest 必须非零退出。不注册 Oxlint 规则，也没有新 package/export。既有 `tests/integration/**/*.test.ts` 发现路径可收集此文件；controller 若把它纳入治理命令，应直接复用上述过滤 integration 命令，根 package/config/registry 由 controller 维护。

### 依据与工具

- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)：对象级权限与每次请求检查的原则。
- [OWASP API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)：拥有 endpoint 权限不代表有权操作给定 ID 所指资源。
- [Cloudflare Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/)：复用既有 Workers/Miniflare 和本地绑定，不新增模拟数据库。
- 项目 runner：[run-integration-tests](../../packages/tooling/src/operations/run-integration-tests.mjs)、[Vitest integration config](../../vitest.integration.config.ts)、[applyD1Migrations setup](../../tests/integration/apply-d1-migrations.ts)。

上述三个外部参考链接于 2026-11-02 返回 HTTP 200；它们是方法与工具依据，项目的独立预期仍来自 tenant 业务边界。
