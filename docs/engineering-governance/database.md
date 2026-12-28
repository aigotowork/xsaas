---
schema: document
description: D1 事务静态约束与生产成员、邀请列表的真实结果、访问计划和读行预算
---

# 数据库治理

> [文档地图](../README.md) · [领域入口](README.md)

本轮细化[工程治理模型](README.md)与[已选提案](../../.controller/engineering-governance/proposal.md)。生产 schema、迁移、查询和观察设施仍由原模块拥有；数据库安全原理见[数据库与迁移](../data/migrations.md)。根插件、配置和 package 注册由 genove 集成，本文不把导出等同于已经全仓启用。

## project/no-d1-transactions

- 原因：D1 不接受 Drizzle 交互式事务发出的 BEGIN / COMMIT；多步写入不能把不受支持的 transaction 当作原子性保证。
- 原理：使用 Oxlint 原生 TypeScript AST 与 lexical scope，追溯 receiver 的工厂 import 和不可变局部别名，再报告其静态 transaction 调用；不依据变量名或字符串搜索推断数据库类型。
- 覆盖：来自 `@xsaas/saas-cloudflare/database/index.ts` 的 `getDB` / `getReadReplicaDB`、同一 `packages/saas-cloudflare/src/database/index.ts` 的相对导入，以及 `drizzle-orm/d1` 的 `drizzle`；支持 import 别名、namespace、const 链、闭包、await、TS 断言、可选调用与字面量计算属性。
- 限制：不追踪跨文件 re-export、函数参数/返回值、对象属性、解构、可变绑定、动态属性或提取后调用的 transaction；不会证明无 where 写入、授权、SQL 注入、所有事务用法或查询成本安全。类型注解本身不是 D1 receiver 来源证明。
- 修复：将可共同提交的 Drizzle 写语句收进一个 `db.batch([...])`，原生 prepared statements 使用 `db.$client.batch([...])`；需要先读取再决定的业务不能机械改写，须保留业务 guard 与条件写入语义。
- 例外：其他 driver、第三方 transaction、被参数遮蔽的同名对象不属于本规则。若确有静态分析无法表达的替代 receiver，先缩小调用点并记录具体理由；不得全目录关闭。
- 验证：`tools/lint/oxlint/database/no-d1-transactions.test.ts` 由已安装 Oxlint 真实解析 TypeScript，37 项测试通过，覆盖报错、作用域遮蔽、别名、type-only import、循环引用与合法 batch；本地 D1 对实际事务 SQL 的支持另由 integration 验证。
- 移除：只有 D1 官方支持交互式事务、项目固定版本的 Drizzle 适配匹配且真实 D1 原子回滚测试通过时，才删除或重新定义本规则；仅有方法的 TypeScript 声明不足以移除。

原生导出：[`noD1TransactionsRule`](../../tools/lint/oxlint/database/no-d1-transactions.js)。建议注册为 `project/no-d1-transactions: error`；无自动修复、无配置参数、无新增依赖。

版本边界：项目使用 `drizzle-orm@1.0.0-rc.4`、`oxlint@1.89.0` 与同版本 `@oxlint/plugins`。安装的 `drizzle-orm/d1/session.js` 中 transaction 确实会发送 `begin`、`commit` / `rollback`，不能以方法存在证明 D1 支持。

上游复用评估：通过 npm 官方发布包核对 `eslint-plugin-drizzle@0.2.3` 的真实 `src/index.js` 与 delete 规则：只导出 `enforce-delete-with-where` / `enforce-update-with-where`，没有 D1 transaction 规则；其 delete 检查使用 `drizzleObjectName` 与 member 名称遍历，而非 import 来源和 lexical binding。发布的 runtime 还 require `@typescript-eslint/utils`（仅列为 devDependency），当前项目不能直接解析该模块。因此无法在不引入依赖的前提下直接复用此包，也不能把对象命名配置作为高置信 receiver 证明。本轮不复制上游实现，只补明确的 D1 事务适配缺口；where 约束仍是待重新评估的候选。

## governance/team-members-query

- 原因：只有过滤字段上存在索引，不能证明实际查询选用了索引；成员与邀请人别名混淆、租户过滤丢失和无界扫描也可能在 mock 结果中被掩盖。
- 原理：integration 应用真实迁移，复用生产 `createTeamMembersQuery` 输出的 SQL 与原始 bind 参数，在本地 D1 执行目标查询并另收 EXPLAIN QUERY PLAN；用独立 fixture 预期核对返回值，单独约束目标查询的 rows_read。
- 覆盖：两个团队、195 用户、194 成员行；目标团队包含 1 个活跃与 1 个不活跃成员，邀请人不是成员本人且另一行没有邀请人，另团队有 192 行。验证 limit=1/2/3、按 membershipId 排序、别名身份、租户隔离和不存在团队的空结果。
- 限制：仅覆盖管理员观察路径复用的这个生产查询构造函数；不证明其他列表、RSC 查询、授权或全仓性能。192 行噪声不是生产容量测试；本地 D1 rows_read 不等于远端延时、网络或生产计费保证，计划也依赖 SQLite/workerd 版本。
- 修复：若结果失败，修复生产查询的别名、筛选或投影；若计划/预算失败，检查真实迁移与查询条件、数据分布和索引选择后由查询拥有者修复，不盲加索引或放宽预算。
- 例外：本查询可使用临时排序 B-tree；没有禁止所有 SCAN，也没有要求任何查询一律走索引。若合法生产查询或索引名称改变，须同时评审独立预期和具体访问路径，不能仅更新快照令测试变绿。
- 验证：`tests/integration/database-governance.test.ts` 在真实迁移后的 Miniflare D1 中 2/2 通过；limit=1/2/3 实测各读取 8 行、返回 1/2/2 行且写入 0 行。成员索引 `team_membership_team_user_unique` 被 SEARCH 选用，team、member_user、inviter_user 均为索引 SEARCH；要求 rows_read 大于 0 且不超过 32，EXPLAIN 开销单独收集。
- 移除：仅在 `createTeamMembersQuery` 与其所有生产调用被删除，或等价的真实 D1 语义/访问路径/预算测试由新查询拥有者接替时移除；mock、字段有 index 的静态检测或一份测试定义不能替代实测证据。

预算参数集中在专用测试文件顶部。32 行是针对 2 个目标成员、成员范围查找、团队和两种用户角色主键查找的宽松回归上限，旨在捕获随 192 个无关成员增长的工作量；不是统一查询评分。测试不设毫秒阈值、不自制 SQL parser、不修改生产 schema、不写任何生产绑定。

本地单文件命令（隔离 Vite optimizer cache；不触发 build/E2E 或全仓 integration）：

```sh
pnpm exec vitest run --config vitest.unit.config.ts tools/lint/oxlint/database/no-d1-transactions.test.ts
INTEGRATION_TEST_SHARD=gov-database-zogora pnpm run test:integration tests/integration/database-governance.test.ts --maxWorkers=1
```

具体命令结果与范围见[任务证据](../../.controller/engineering-governance/tasks/database.md)。测试产生的数据只在 runner 的临时 D1 中，不触及 `.wrangler` 开发数据库。

## 邀请列表的查询模型

生产构造位于 [`team-invitations-query.ts`](../../packages/saas-server/src/modules/teams/repository/invitations-query.ts)，两个原调用点仍在 [`team-members.ts`](../../packages/saas-server/src/modules/teams/service.ts)。本轮只提取原生 Drizzle 查询，保留原投影、关系、筛选和调用点的 `new Date()`；无业务、权限、索引或迁移变更。选择依据是已有 Teams 用户路径，以及同一邀请表分别按 email/team 读取时的历史数据增长风险，不声称已有线上频率或延迟测量。

| 读取 | 触发与必要结果 | 范围与访问模型 |
| --- | --- | --- |
| inbox | Teams 页的 `pending-invitations.tsx` → invitation Action → `getPendingInvitationsForCurrentUser`；每项 invitation 加所属 team 和邀请人摘要 | email 等值、acceptedAt IS NULL、expiresAt > now；email/pending/expiry 索引范围读取，每个结果各按主键查一次 team 和 inviter |
| team pending | 团队页及邀请 API → `getTeamMemberManagementData` 的 pending 分支；每项 invitation 的 id/email/roleId/isSystemRole/createdAt/expiresAt | teamId 等值和相同 pending/expiry 条件；team/pending/expiry 索引范围读取，无关系扩张 |

两个外层查询均为完整列表，没有 `ORDER BY`、`LIMIT`、offset 或分页契约；预期按集合比较，不为测试引入分页。inbox 关系子查询的原生 `LIMIT 1` 只限制单个主键关系，不截断邀请列表。inbox 内部继续读取原完整 invitation 行，服务 DTO 继续排除 token；本轮未扩大投影。

同一 [`governance-query-invitations.test.ts`](../../tests/integration/governance-query-invitations.test.ts) 用真实迁移后的本地 D1：4 用户、5 团队、9 条初始邀请，各查询固定返回 2 项；另有其他 email/team、已接受、刚到期和已到期记录。每阶段分别增长 0/64/192 条「其他 team/email 的有效邀请」「同 team 已到期邀请」「同 email 已接受历史」，总噪声为 0/192/576。显式 fixture 指定目标行，不通过再次运行相同谓词生成预期；完整关系/投影和非空生产 DTO 另用 ORM/服务验证。测试仅注入请求身份和既有权限门控的上下文，不证明权限规则。

计量：从生产构造的 `toSQL()` 保留原 SQL 和 bind 分别执行目标与 EXPLAIN；预算只统计单次目标 SELECT 的 `rows_read`、`rows_written`，不叠加 fixture、ORM 解码验证、服务的其他读取、EXPLAIN 或索引 probe。stdout 保留该次原 SQL/bind、阶段读行数及实际计划。索引 DDL 后本地 D1 可能复用旧 EXPLAIN 文本，故只在诊断语句末尾添加每次观察的注释以重新 prepare，目标 SQL/bind 不变。

## governance/pending-user-invitations-query

- 原因：Teams inbox 不应因其他用户/团队的邀请和同邮箱已接受历史增长而扫描整表；mock 无法证明实际关系身份、完整结果或访问路径。
- 原理：生产 `createPendingUserInvitationsQuery` 的原 SQL/bind 在迁移后 D1 执行；独立指定 invitation/team/inviter 预期，约束 email/pending/expiry SEARCH、两种关系的主键 SEARCH、读行预算和噪声增长不变性。
- 覆盖：两个邮箱、缺失邮箱、now/+60s/+120s 严格到期边界；同邮箱跨团队的 2 项结果、另一个邮箱的 1 项、已接受/到期记录排除、不同邀请人身份、原始关系字段及非空生产 DTO。最大 576 噪声行时仍完整返回 2 项。
- 限制：只度量选定查询的本地工作，不覆盖请求的总查询数、鉴权、远端副本、返回字节、并发、线上容量或延迟；当前外层无分页和目标项数上限，32 行预算只适用于这里固定 2 项的 fixture。
- 修复：结果失败先查 email/expiry 条件、关系及 DTO；预算或计划失败应先复核真实迁移、数据分布和原 bind，再修复查询或索引设计。新增索引需要独立 schema/迁移评审，不能直接放宽阈值。
- 例外：允许两个 `SCAN t`，它们是各自主键查找、原生 LIMIT 1 后的关系 materialization，不是 invitation 表扫描；不规定全项目所有 SCAN 均非法。合法生产查询/driver 变化需重审模型。
- 验证：本地 0/192/576 噪声时均读 7 行、写 0 行，预算 `0 < rows_read <= 32`；根路径为 `team_invitation_email_pending_idx (email=? AND acceptedAt=? AND expiresAt>?)`。仅在该 runner 临时 D1 移除普通 email 索引后，同结果改为部分唯一索引 SCAN、读 396 行，同一个预算断言明确拒绝；finally 恢复索引后回到 7 行和原 SEARCH。
- 移除：只有生产 inbox 查询及全部调用已删除，或拥有者提供等价的真实 D1 结果、范围计划、噪声增长和退化拒绝验证后替换；单独的索引存在断言或 mock 不等价。

## governance/pending-team-invitations-query

- 原因：团队管理 pending 列表会积累同团队已到期邀请，只有 teamId 可用的索引不足以保证有效邀请范围读取。
- 原理：复用生产 `createPendingTeamInvitationsQuery` 的原 SQL/bind；同时核对独立结果/六字段投影、team/pending/expiry SEARCH 与读行预算，不只检查索引名。
- 覆盖：两个团队、缺失团队、now/+60s/+120s 边界，目标团队 2 个不同邮箱，另一团队 1 项；验证非空 `getTeamMemberManagementData` 邀请 DTO，及相同的三个噪声阶段。
- 限制：只覆盖 pending 分支，不把并行的成员、role 查询或权限门控纳入 16 行预算，也不证明其他列表、目标团队很大时的容量或远端性能；外层原本无分页和排序。
- 修复：核对 teamId、pending/严格 expiry 条件和投影；计划/预算失败由拥有者检查现有复合索引及实际选择。若有效目标项数或产品契约改变，须先调整 fixture/工作模型，不能机械调高上限。
- 例外：没有全表 SCAN 禁令或「所有过滤字段必建索引」规则；小型有意扫描需按各自必要结果/工作模型单独论证。本列表不得依赖数据库偶然顺序。
- 验证：三个阶段均读 3 行、写 0 行，预算 `0 < rows_read <= 16`；使用 `team_invitation_team_pending_idx (teamId=? AND acceptedAt=? AND expiresAt>?)`。移除该普通索引后，同结果退到 `team_invitation_team_email_pending_unique (teamId=?)`、读 197 行，同预算断言拒绝；finally 恢复后为原 SEARCH/3 行。
- 移除：生产 team pending 读取及调用删除，或有等价的实际 SQL/bind、独立结果、范围访问和增长/退化预算证据替代时移除。

预算依据：固定 2 项目标时，inbox 涉及 invitation 范围与两次关系主键读取，team 仅涉及 invitation 范围；32/16 为宽松回归余量，低于单个 192 行无关/历史群体导致的退化读取量。预算不是全局评分或生产计费/延迟承诺。普通索引只在测试自有临时 D1 中移除并恢复；没有改变仓库 schema 或生产数据库。

当前实测版本：`drizzle-orm@1.0.0-rc.4`、`@cloudflare/vitest-plugin@1.4.7`、`vitest@4.1.11`、`wrangler@4.152.0`；锁定传递运行时为 `miniflare@5.20261019.2-beta` / `workerd@1.20261019.1`，测试 compatibility date 为 `2026-04-21`。本地 D1 不暴露 `sqlite_version()`，未推测内部 SQLite 版本。升级 driver/runtime 或迁移时重新审视 SEARCH 输出和预算，不能只接受文本快照。

领域命令：

```sh
pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/teams/team-members.test.ts
INTEGRATION_TEST_SHARD=gov-query-valiro pnpm run test:integration tests/integration/governance-query-invitations.test.ts --maxWorkers=1
```

本轮 2 项新增 integration、3 项既有局部 unit 均通过；既有 invitation lifecycle 4 项和 database governance 2 项也通过。主控已将 `tests/integration/governance-query-invitations.test.ts` 接入统一 `test:governance`，`verify` 随之包含此场景。该组合入口的本轮集中执行仍待共享验证窗口，领域聚焦通过不等于整仓通过。详细执行与工具限制见[本批任务](../../.controller/engineering-governance/enforcement/tasks/query-expansion.md)。

集成接收时发现 fixture 的数据库用户 email 类型允许 null，新增真实非空检查后才将该值用于邀请输入；未改生产 schema 或预算。修后聚焦 type-aware lint 通过，完整 typecheck 与 D1 复核仍待执行，当前状态由[集成任务](../../.controller/engineering-governance/enforcement/tasks/integration.md)拥有。

## 官方资料

- [Drizzle 官方 ESLint 插件](https://orm.drizzle.team/docs/eslint-plugin)：优先复用已维护的通用 where 防护。
- [官方 npm 发布包元数据](https://registry.npmjs.org/eslint-plugin-drizzle/0.2.3)：本轮读取 tarball 内实际 index、delete 规则与 package 声明，未安装该包。
- [Drizzle D1 adapter](https://github.com/drizzle-team/drizzle-orm/tree/main/drizzle-orm/src/d1)：升级时重审实际发送的事务 SQL；当前精确行为以安装的 rc.4 为准。
- [D1 database API 与 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)：D1 批次原子提交/失败回滚。
- [D1 查询指标](https://developers.cloudflare.com/d1/worker-api/return-object/)：rows_read、rows_written 的口径。
- [D1 索引实践](https://developers.cloudflare.com/d1/best-practices/use-indexes/)：真实查询与索引的关系。
- [SQLite EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html)：SEARCH、SCAN、临时 B-tree 与输出格式边界。
- [Oxlint JavaScript plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)：沿用项目已有 parser 与 scope manager，不引入第二套 AST。
