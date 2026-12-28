---
schema: document
description: Fork 上游同步边界、版本升级流程、Worker 回滚与 D1/DLQ 故障恢复手册
status: active
---

# 上游同步、版本升级与故障恢复

> [文档地图](../README.md) → [开发与验证](README.md) · [生产准备](../getting-started/production.md) · [发布就绪度](release-readiness.md)

本文定义基于 xsaas 派生产品（fork 或同仓库多应用）时的**同步边界**、**升级流程**与**生产回滚/恢复操作**。所有操作优先使用 Git、Wrangler、D1 Time Travel 与 Cloudflare Queues 原生能力，不引入自研同步或回滚脚手架。

---

## 一、目录所有权与上游同步边界

保持上游可无痛合并的核心原则是**不在共享包内硬编码产品逻辑**：

| 层级 | 路径 | 所有权 | 上游同步策略 |
| --- | --- | --- | --- |
| 共享能力层 | `packages/*`、`tools/*`、`scripts/*`、`vitest.*.ts`、`tsconfig.engineering.json` | 上游基座 | 直接合并上游变更；如有定制需求，优先以显式配置/端口注入扩展 |
| 工作流与治理 | `.github/workflows/*`、`.oxlintrc.json`、`docs/engineering-governance/*` | 上游基座 | 直接合并；CI 矩阵由 `discoverApplications()` 自动发现 `apps/*` |
| 产品应用层 | `apps/<your-app>/*`（配置、Host、Client/Admin 组合、业务扩展、商业目录、内容、D1 迁移、生成物） | 派生产品 | 完全归产品所有，上游不会覆盖你的新应用目录 |
| 参考模板 | `apps/starter/*`、`apps/example/*`、`apps/fieldnotes/*` | 上游示例 | 若你通过 `pnpm app create <id>` 新建独立应用，建议保留上游模板不动或按需参考 |

### 推荐的两种使用方式

1. **同仓库新建独立应用（推荐）**：执行 `pnpm app create <id> --from example`（或 `--from fieldnotes` / `--from starter`），所有产品代码收敛在 `apps/<id>/`，合并上游 `packages/` 更新几乎零冲突。
2. **直接改造 `apps/starter/`**：适合单产品快速起步，但合并上游时需要手动审阅 `apps/starter/` 下的配置与迁移冲突。

---

## 二、Fork 同步上游的标准流程

### 1. 首次关联上游仓库

```sh
git remote add upstream <xsaas-upstream-git-url>
git fetch upstream --tags
```

### 2. 合并新版本并完成契约再生

```sh
git checkout -b chore/upgrade-xsaas-vX.Y.Z
git merge --no-ff upstream/main   # 或指定发布 tag：upstream/vX.Y.Z
```

解决冲突后，按以下顺序同步依赖、生成物与数据库：

1. **查看变更说明**：阅读 [CHANGELOG](../../CHANGELOG.md) 中的 Breaking Changes 与迁移提示。
2. **同步依赖**：`pnpm install`
3. **重新生成契约与客户端**（针对你的应用 `<id>`）：
   ```sh
   pnpm app --app <id> generate
   pnpm app --app <id> cf-typegen
   ```
4. **检查数据库 schema 变化**：若上游更新了共享表结构，执行 `pnpm app --app <id> db:generate <migration_name>`，并严格按 [D1 迁移规则](../data/migrations.md) 核对生成的 SQL，确认不存在 `CREATE TABLE __new_*` 等表重建语句。
5. **验证你的应用**：
   ```sh
   pnpm app --app <id> lint
   pnpm app --app <id> typecheck
   pnpm app --app <id> check:vinext
   ```
   然后运行对应单测、集成测试与 E2E，确认无回归后再合入 `main`。

---

## 三、生产发布回滚与故障恢复手册

生产发布遵循 `expand-before-deploy`（先应用向后兼容的 D1 扩展迁移，再部署封存 Worker 候选）。当新版本在线上出现异常时，按以下分级处置：

### 1. Worker 代码回滚（分钟级）

使用 Cloudflare Workers 原生版本回滚，无需重新构建：

```sh
# 1) 查看当前应用的部署历史与版本 ID
pnpm exec wrangler deployments list --config apps/<id>/host/wrangler.jsonc

# 2) 回滚到上一个健康版本
pnpm exec wrangler rollback --config apps/<id>/host/wrangler.jsonc
```

回滚完成后立即验证：

- 存活探针：`GET https://<your-domain>/_worker/health` 返回 `200 { "ok": true }`
- 就绪探针：`GET https://<your-domain>/_worker/ready` 返回 `200 { "ok": true, "checks": { "d1": "ok", "kv": "ok" } }`
- 按需清理 CDN 缓存（Cloudflare Dashboard 或 `packages/tooling/src/operations/release-purge.mjs`）。

> 因为发布前只允许 `expand-before-deploy` 兼容迁移，旧版 Worker 可直接在新版表结构上安全运行，无需同步回退 D1。

### 2. D1 数据库误写恢复（Time Travel）

D1 不支持 SQL 自动回滚；如发生严重数据误写，使用 D1 原生 Time Travel 恢复到事故前书签或时间戳：

```sh
# 1) 查询目标时间点的恢复书签
pnpm exec wrangler d1 time-travel info <database-name> \
  --timestamp="2026-12-28T00:00:00Z" \
  --config apps/<id>/host/wrangler.jsonc

# 2) 确认影响范围后执行恢复（不可逆，先记录当前书签以便反悔）
pnpm exec wrangler d1 time-travel restore <database-name> \
  --bookmark="<bookmark-id>" \
  --config apps/<id>/host/wrangler.jsonc
```

建议至少每季度在非生产环境执行一次 Time Travel 恢复演练，验证备份可读且应用探针恢复正常。

### 3. 队列死信（DLQ）排查与重放

> **既有环境升级前置条件**：Cloudflare Queues 要求 `wrangler.jsonc` 中声明的 `dead_letter_queue` 在部署前已存在。既有生产环境首次合并 DLQ 配置并部署前，必须先执行 `pnpm run setup`（或 `pnpm exec wrangler queues create <project>-scheduler-dlq`）创建死信队列，否则 `wrangler deploy` 会被拒绝。

调度队列 `SCHEDULER_QUEUE` 在消费者重试达 `max_retries`（默认 5 次，即第 `max_retries + 1` 次投递失败）后会：

1. 在追踪 span 上标记 `app.scheduler.dlq_imminent: true` 并输出错误日志；
2. 由 Cloudflare Queues 自动将消息路由至死信队列 `<project>-scheduler-dlq`（不再静默丢弃）。

排查与恢复步骤：

1. 在 Cloudflare Dashboard → Queues → `<project>-scheduler-dlq`（或通过管理台队列诊断）查看死信消息体与失败原因。
2. 修复根因（例如下游 Stripe/邮件凭据或 D1 异常）并部署修复版本。
3. 对幂等任务（如 `team.sessions-refresh`、`billing.cancel-subscription`、`cms.repurge-entries`），通过 Cloudflare Queues 重放或触发对应管理动作重新入队。

> 对于关键一次性任务（`enqueueTeamSessionsRefresh`、`enqueueBillingCancelSubscription`），当 `queue.send` 瞬时不可用时，调度器会自动将任务降级写入 D1 `scheduled_job` 持久表，由每 5 分钟运行的 Cron 自动补发到队列。
