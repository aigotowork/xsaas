---
schema: document
description: xsaas SaaS 基座公开发布就绪度审视结论、已完成改造与后续演进路线图
status: active
---

# 发布就绪度与后续演进路线图

> [文档地图](../README.md) → [开发与验证](README.md) · [常见任务配方](task-recipes.md) · [多应用组合方案](application-composition/README.md)

本文记录对 xsaas 多应用 SaaS 基座的六维系统审视结果（多应用组合、SaaS 基座能力、Agent/开发者体验、架构与代码健康、安全与运维、公开发布配套），区分**已落地改进**与**待推进路线图**，避免问题在会话切换或后续迭代中丢失。

## 一、当前阶段已落地改造

| 维度 | 改造项 | 落地位置 |
| --- | --- | --- |
| 多应用创建 | 新增 `pnpm app create <id>` / `pnpm run app:create <id>` 脚手架：从模板应用复制源输入（自动排除 `.env`/`.build`/`.cache`/`generated`/`release.json`/模板专属闭环测试/生成客户端）、重写包名/Wrangler/client/`config/constants.ts`（独立站点名、URL 与 Cookie 名）、强制派生存储 `remote: false` 且保持 `KV_STORE`/`OAUTH_KV` 共用命名空间 ID、自动脱敏 Starter 私有部署配置、自动分配不冲突端口并更新根 `tsconfig.json`；消除 `example`/`fieldnotes` 测试夹具中的字面量应用 ID 硬编码 | `packages/tooling/src/application/create-app.mjs`、`command.mjs`、`apps/{example,fieldnotes}/tests/` |
| 多应用校验 | 增加跨应用唯一性测试，校验 `id`、`projectName`、`migrationRoot` 与端口不冲突 | `packages/tooling/src/application/context.test.mjs` |
| 动态 CI 矩阵与快速通道 | 由 `discoverApplications()` 自动生成 `static-checks` / `integration-tests` / `e2e-tests` 三类矩阵，新应用自动纳入 CI 与商业目录校验；收紧 `docs-only` 为显式文档白名单（排除 codegen/content `.md`），`docs-checks` 运行 `docs:check` + `check:structure` + `check:governance`，并新增无矩阵汇聚门禁 `ci-required` 供分支保护引用；为 `deploy.yml` 与 `native-analysis.yml` 补齐 PR 级取消且不阻塞多应用并行发布 | `packages/tooling/src/operations/ci-matrix.mjs`、`.github/workflows/{deploy,native-analysis}.yml` |
| 能力组合去伪装 | `createAuthServer` / `createAuthDatabase` 支持按需省略 `promotion`、`readReferralCandidate`、`analytics`，移除 `apps/fieldnotes/server/auth.ts` 的空实现桩，同时保持 `password-session` 模式 fail-closed | `packages/saas-server/src/composition/identity/auth-server.ts`、`native-auth.ts`、`apps/fieldnotes/server/auth.ts` |
| 队列 DLQ 与关键任务持久降级 | `wrangler.jsonc`、`setup/cloudflare`（共享单次 `/queues` 列举）与 `external-resource-metadata.ts` 全链路配置并投影 `<project>-scheduler-dlq`；构建期从 `wrangler.jsonc` 注入 `__SCHEDULER_MAX_RETRIES__`，`worker.ts` 按 `attempts > maxRetries` 精确打标 `app.scheduler.dlq_imminent: true` 且空 body 不中断批处理；Cron 将 `scheduled_job_dispatch` 纳入独立异常隔离 span，防止队列故障拖垮其他运维 sweep；`enqueueTeamSessionsRefresh` 与 `enqueueBillingCancelSubscription` 队列异常时自动降级持久化至 D1 `scheduled_job` | `apps/starter/host/wrangler.jsonc`、`packages/saas-server/src/modules/scheduler/{scheduler,worker}.ts`、`packages/tooling/src/build/{wrangler-config,external-resource-metadata}.ts`、`packages/tooling/src/setup/cloudflare/` |
| Worker 就绪探针 | 保留零 I/O 存活探针 `/_worker/health`（限定 `GET`/`HEAD`、`Cache-Control: no-store`），新增惰性加载就绪探针 `/_worker/ready`（限时校验 D1 与 KV、超时不泄漏未处理 Rejection、不泄露内部错误），同步接入 `starter`/`example`/`fieldnotes` 全部 Worker 入口及生产候选运行时验收 | `packages/saas-cloudflare/src/runtime/readiness.ts`、`packages/saas-vinext/src/worker.ts`、`apps/{example,fieldnotes}/host/worker-entrypoint.ts`、`packages/tooling/src/operations/release-runtime.mjs` |
| 安全响应头 | 在 Worker 边缘缓存写入前与外边界统一注入 `X-Content-Type-Options`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy`、默认 `Content-Security-Policy` 与 HTTPS HSTS（`/swagger-ui/` 显式放行同源 `SAMEORIGIN`/`frame-ancestors 'self'`，不覆盖路由自带策略） | `packages/saas-cloudflare/src/runtime/security-headers.ts`、`packages/saas-vinext/src/worker.ts`、`apps/{example,fieldnotes}/host/worker-entrypoint.ts` |
| SVG 存储型 XSS 防护 | 读路径规范化 MIME essence（兼容参数与大小写）对 SVG 强制 `CSP sandbox` + `Content-Disposition: attachment`；写路径设 512 KB 上限、剥离 BOM、拒绝 `<script>`、事件处理器、`<foreignObject>`、任意命名空间 `*:href` 外链、CSS 反斜杠转义/危险 `style` 与 CDATA | `packages/saas-server/src/runtime/http/resources/cms-images.ts`、`packages/saas-server/src/modules/cms/icons/svg-markup.ts`、`packages/saas-server/src/modules/cms/media/{upload,images}.ts` |
| 数据性能 | 消除计费权益仓库 `listPaidPurchases` 的 N+1 查询，并将 `entitlements.ts` 与 `checkout.ts` 的动态 `inArray` 收敛为单参数 `json_each` 查询，避免超过 D1 100 变量上限 | `packages/saas-server/src/modules/billing/repository/{entitlements,checkout}.ts` |
| 上游同步与回滚手册 | 新增 [上游同步、版本升级与故障恢复](upgrading.md)，明确共享层/应用层同步边界、Fork 升级流程、Wrangler 回滚、D1 Time Travel 与 DLQ 恢复操作 | `docs/development/upgrading.md`、`docs/getting-started/production.md` |
| Agent 体验与文档卫生 | 重写根 `AGENTS.md` 移除过期 XSAASR-1 独占执行锁；清理子目录 `AGENTS.md` 中的过期锁；新增一页式 [常见任务配方](task-recipes.md)；补齐 `apps/fieldnotes/AGENTS.md`；通过 `.ignore` 从默认搜索排除 `.controller/` 与 `.sketches/`；删除根残留文件 `1`；修复 `.env` 路径与多应用文档矛盾 | `AGENTS.md`、`.ignore`、`docs/development/task-recipes.md`、`docs/configuration.md` |
| 模板隐私与脱敏 | 脱敏 `apps/starter/host/wrangler.jsonc`（移除私有 `account_id`/`routes`/部署级 `vars`/`migrations`，D1/KV/R2 改为本地占位 ID 与 `remote: false`）、`apps/starter/config/constants.ts`、`packages/saas-vinext/src/utils/root-metadata.ts` 与文档中的私人域名/邮箱/资源 ID；修复 `cf-typegen` 传相对路径并重新生成 `worker-configuration.d.ts` 消除本机绝对路径 | `apps/starter/host/wrangler.jsonc`、`apps/starter/config/constants.ts`、`packages/tooling/src/application/command-plan.mjs`、`apps/*/host/worker-configuration.d.ts` |
| 许可与发布合规 | 根 `LICENSE` 切换为官方 SPDX `PolyForm-Noncommercial-1.0.0`（同步 `package.json`、生成客户端与 `README.md`），并在 `NOTICE` 保留上游 MIT 版权声明 | `LICENSE`、`NOTICE`、`package.json`、`README.md`、`packages/tooling/src/codegen/generate-api-clients.mjs` |
| 公开发布与 CI 卫生 | 补齐 `SECURITY.md`、`CONTRIBUTING.md`、`CHANGELOG.md`、`.github/PULL_REQUEST_TEMPLATE.md` 与 Issue 模板；为 `.github/workflows/deploy.yml` 增加 PR 级 `concurrency` 取消（不取消 `main` 与发布任务） | `SECURITY.md`、`CONTRIBUTING.md`、`CHANGELOG.md`、`.github/` |

## 二、剩余关键缺口与优先路线图

以下项目涉及较大跨模块设计、外部服务凭据、业务决策或破坏性数据库迁移，列为后续独立里程碑推进：

### P1 — 生产级安全、合规与 SaaS 平台能力

1. **管理员/员工 MFA（TOTP）**
   - 现状：认证支持密码、Passkey、OAuth/OIDC，尚未接入 Better Auth `twoFactor`（TOTP + 恢复码，需新增 `twoFactor` 表与迁移及前端配置/验证流）。
   - 建议：接入 `twoFactor` 插件，支持为 `admin`/`staff` 角色强制 MFA 或 Passkey，并补齐恢复与审计测试。
2. **账户删除与数据导出（按需合规闭环）**
   - 现状：`packages/saas-server/src/modules/account/` 仅覆盖资料、会话与密码找回，当前阶段按产品规划暂缓自助注销账户与数据导出。
   - 建议：上线 GDPR/CCPA 要求前实现账户删除（校验活跃订阅与团队所有权转移、D1 batch 清理/匿名化、R2/KV 清理、审计记录）与结构化 JSON 数据导出。
3. **统一审计日志、出站 Webhook 与多通道通知**
   - 现状：审计事件分散在 API Key / Ban 等子域；缺少租户级出站 Webhook（签名/重试/投递日志）；通知仅支持站内信，缺少邮件通道与偏好（注：工作区席位限额 `workspace.seats` 已在团队邀请写路径强制执行）。
   - 建议：先落地统一 append-only 审计表与管理台查询视图，再按需补齐出站 Webhook 与通知偏好。
4. **多应用真实远端发布演练**
   - 现状：CI 矩阵已由 `discoverApplications()` 自动驱动；`apps/example` 与 `apps/fieldnotes` 仍为本地示例应用，尚未绑定真实 Cloudflare 账户与 `release.json`；`setup` 尚未自动校验或引导创建 `<app>-production` GitHub Environment。
   - 建议：准备至少一个非 starter 应用的真实 Cloudflare 资源与 `release.json` 完成端到端远端发布演练。

### P2 — 架构解耦、仓库瘦身与强一致限流

5. **架构解耦与仓库瘦身**
   - 现状：共享包存在约 1,419 处 `@xsaas/app/*` 反向引用；契约注册表有 117 处字符串 `module: "..."` 绑定；`apps/fieldnotes/db/historical-identity.ts` 手写复制了核心身份表（避免触发 D1 表重建）；`.controller/` 历史记录占用约 42MB。
   - 建议：逐步将高频 `@xsaas/app/config/*` 收敛为显式注入契约；按需归档 `.controller/` 历史快照。
6. **强一致限流与定期演练**
   - 现状：KV 限流在高并发跨 PoP 下为最终一致；回滚与 D1 Time Travel 手册已补齐但需定期演练。
   - 建议：对关键认证限流桶评估接入 Cloudflare Rate Limiting 或 Durable Object；按季度执行 D1 Time Travel 恢复演练。
