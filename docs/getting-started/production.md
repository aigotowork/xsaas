# 生产准备与首次发布

> [文档地图](../README.md) → [初始化流程](README.md)

先完成 [信息准备](preparation.md)和 [项目定制](../development/customization.md)。这里定义阶段和验收；确切参数、权限、同步目标及恢复行为由 [setup 参考](../setup.md)负责。发布入口必须显式选择应用；应用上下文、Wrangler、D1 历史、候选产物和 metrics 必须保持同一应用身份。

## 执行路径

| 阶段 | 操作 | 可核对的结果 |
| --- | --- | --- |
| 1. 目标与权限 | 确认账户、域名、仓库、回复邮箱、发件信息和管理员；私下提供凭据 | 目标归属明确，所需产品已启用 |
| 2. 只读检查 | 向导中“检查配置”，或 `pnpm app --app <id> setup --check` 并显式提供目标 | 必要输入与可自动同步项分别列出；exit 2 表示仍有待办 |
| 3. 审阅计划 | 查看将创建/复用的资源、文件改动、D1 迁移、首位管理员及配置同步 | 可以确认具体账户、项目和影响 |
| 4. 执行准备 | 向导中确认执行，或交互 `pnpm app --app <id> setup` | 资源与配置准备；中断时保留已有成功结果 |
| 5. 复查 | 使用相同目标再次 `--check` | 必要前置项已解释并处理；配置就绪不等于线上功能通过 |
| 6. 检查与发布 | 审阅 diff，运行 [AGENTS](../../AGENTS.md)要求的检查，在 PR 验收，合入后授权手动发布 `main` | GitHub Actions 验收封存生产候选，再经所选 Environment 执行迁移/部署 |
| 7. 业务验收 | 在实际域名检查所选用户旅程 | 版本、登录、邮件及所选服务有实际结果 |

本地界面通过 `pnpm app --app <id> setup:ui` 启动，执行同一个 selected setup。根 `pnpm run setup` 与 `setup:ui` 明确选择 Starter，不会根据当前目录切换产品。CLI 用户先用 `--help` 阅读选项；自动化的 `--yes` 跳过交互，应只用于已确认的具体目标。`--no-stripe` 跳过 Stripe 准备，**不会关闭已有计费或删除凭据**。

## 独立应用发布计划

工作流使用 `node packages/tooling/src/application/run.mjs --app <id> -- node packages/tooling/src/operations/release-command.mjs plan` 解析目标。`apps/<id>/release.json` 是应用拥有的非敏感发布声明；缺少它的应用仍可本地构建和验证，但会在远端准备边界明确拒绝。Starter 保留既有发布身份和未加前缀的 `CLOUDFLARE_*` GitHub 输入；其他应用必须配置自己的声明、Worker、D1/KV、域名、变量前缀和 secret，绝不回退 Starter。仓库中的 Example 和 Fieldnotes 目前没有生产发布声明；只有准备齐各自资源及发布声明后才能作为生产目标。

| 发布输入 | 唯一拥有者与检查 |
| --- | --- |
| 应用与资源身份 | `apps/<id>/package.json#xsaas` 及 `host/wrangler.jsonc`；核对 Worker、账户、域名、D1/KV 与应用自有迁移目录。远端发布要求 `APP_TEST_MODE=false`，不能使用 local-only/占位资源。 |
| 发布策略 | `apps/<id>/release.json`；声明 `automatic`、`githubVariablePrefix` 和 `migrationStrategy: "expand-before-deploy"`。`automatic` 为既有声明字段，不触发 GitHub 部署；非 Starter 的前缀必须非空。 |
| CI 公开输入 | 按声明前缀配置 GitHub variables，例如 `XSAAS_MYAPP_CLOUDFLARE_ACCOUNT_ID`、`XSAAS_MYAPP_NEXT_PUBLIC_SITE_URL`；运行时公开值仍由选定 Wrangler/config 拥有，须与 CI 目标一致。 |
| GitHub 部署环境 | 预先配置 `<app>-production`（Starter 为 `starter-production`），自定义部署规则仅允许 main 分支，无 tag 规则。工作流用只读 API 复核；无法读取时停止部署。 |
| CI 与运行时秘密 | CI 使用同一前缀下的 `CLOUDFLARE_API_TOKEN` secret；Worker 的 `AUTH_SECRET` 等按实际已安装能力另行设置。CI secret 存在不证明 Worker secret 已设置，也不能从另一个产品借默认值。 |
| 数据库兼容 | 发布前读取选定数据库的实际 journal；待应用迁移须在 `compatibleMigrations` 中有精确名称、SQL hash 和旧/新 Worker 兼容依据。首次建库同样要明确历史初始化方案，不从占位 ID 或本地种子推断远端已准备。 |
| 实际源码版本 | 先审阅并交付本次源码到目标仓库。Actions 消费所选 ref 的提交，不消费本地未提交文件；必须记录实际 SHA，不能仅因现有远端 workflow 成功就声称新版本已部署。 |

同仓 PR 的生产计划就绪时，在同一 run 的完整三 App 验收后构建并本地运行封存候选；也可在非 main 分支手动运行 [deploy 工作流](../../.github/workflows/README.md)，选定 `application` 并保持 `publish=false`、`test_release=false`，复核生产产物而不部署。真正发布需手动选择 main、`publish=true`、`test_release=false`。两者同时为 true 会被拒绝。单选 `test_release` 是较窄诊断流程，不会部署，也不算完整验收。Stripe test 是支付账户模式，与这些 CI 模式无关：当前 Starter 示例继续使用 Stripe test，完整发布验收照常运行。独立 Fallow 审计仍按原严格工作流接收。

改共享 SaaS 基座时，先按[契约迁移](../development/contract-driven-migration.md)更新原生声明、实现、组合与真实消费者，再对受影响的两个应用分别生成、校验和验证。每个实际发布的应用按自己的 origin、资源和源码版本重新形成候选；一个应用的产物或通过记录不能代替另一个应用。

E2E 预览构建的 `NEXT_PUBLIC_SITE_URL` 是本地 origin，不能直接发布。发布作业在通过检查后清理选定应用旧输出，在生产公开 origin 下重新执行一次 native build，并将 commit、声明、Wrangler 身份、迁移历史、Worker/asset 内容和生成的指针写入候选。下载候选后再次计算这些摘要；应用、配置、origin、history 或产物改变都会拒绝部署。publish 前的 `candidate-runtime` 会直接使用同一 `server/wrangler.json` 在隔离本地 D1 上运行，不调用 build；它保持 `APP_TEST_MODE=false`，只注入临时本地 origin/secret 与 local binding，并记录 Worker 启动、匿名私有操作 401 和 foreign Origin 403。发布步骤不重构建。

D1 迁移先读取选定数据库的 migration journal，只允许 release 声明中以 SQL SHA-256 和兼容性证据明确列出的 expand-before-deploy 迁移。准备失败不部署；多段迁移的部分成功按已应用状态处理，不能假定全局事务或自动 SQL 回滚。没有旧/新 Worker 兼容证据的历史必须拆分版本或走维护流程。

## 发布后验收

| 检查 | 成功证据 | 不足以证明成功的信号 |
| --- | --- | --- |
| 发布版本 | 正确仓库的 Actions 成功，目标域名对应新 Worker 版本 | 仅本地 build 成功 |
| 管理员 | 选定身份可实际登录并访问授权后台 | bootstrap 报告已有管理员 |
| 账户与邮件 | 注册/重置的实际邮件到达，链接可完成流程 | 仅存在 `EMAIL` 绑定或发信域 |
| OAuth（如启用） | 在正确域名完成提供方回调并返回本地化页面 | 只存在 client ID/secret |
| Stripe（如启用） | 测试支付、webhook 和工作区权益一致 | setup 创建了价格或配置了 key |
| Analytics（如启用） | 同意状态正确且目标 GA4 环境可观察到数据 | 配置为 configured-to-attempt |
| SEO | 正确域名、品牌元数据和明确的索引选择 | 测试站误开索引 |

setup 只准备 **Stripe test** 资源。上线真实收费需要独立核对 live 账户、密钥、价格、webhook 和支付验证，不能把 test 准备结果当作 live 就绪。

AI 执行 Cloudflare 生产资源操作时，使用 [生产部署技能](../../.agents/skills/prepare-cloudflare-production-deployment/SKILL.md)的账户发现和授权流程。技能是资源操作手册，setup 是现有 CLI；它们不是两个必须重复执行的初始化过程。缺少 MCP 时遵循技能的 fallback 规则。真实认证回调以 [setup](../setup.md#credentials-to-prepare-once)和原生认证配置为准，当前 Google 路径是 `/api/auth/callback/google`。

遇到中断或权限不足，回到 [setup 的结果与恢复](../setup.md#results-and-recovery)；不要通过重建资源、重置密码或重复发布来猜测是否成功。上线后的配置诊断和平台链接分别见 [配置](../configuration.md)与 [资源中心](../external-resources.md)；生产回滚、D1 Time Travel 与队列 DLQ 恢复见 [上游同步与故障恢复](../development/upgrading.md#三生产发布回滚与故障恢复手册)。
