# 项目配置体系

> [文档地图](README.md) · [领域入口](README.md)

应用配置统一由所选应用的 `apps/<id>/config`（示例：[`apps/starter/config`](../apps/starter/config/README.md)）定义、校验和读取。业务模块使用有类型的配置，setup 使用同一份定义提供引导，后台 `/admin/config` 展示安全的状态信息。

## 配置放在哪里

| 类别 | 示例 | 存储与生效 |
| --- | --- | --- |
| 服务端凭据 | Stripe Secret key、Google Client Secret | Worker secrets；通过 setup 同步支持的输入 |
| 普通部署配置 | Google Client ID、账户/zone ID、开关默认值 | `apps/<id>/host/wrangler.jsonc` vars；部署后生效 |
| 运营功能开关 | Google/GitHub/OIDC 登录、验证码、新购买、API Key | D1 保存覆盖值；后台保存后新请求生效 |
| 前端公开配置 | Stripe Publishable key、Turnstile Site Key、功能状态 | 页面加载或导航时从不缓存的公开端点读取；只提供明确声明的字段 |
| setup 输入 | 目标域名、管理员邮箱、Google JSON 路径 | `apps/<id>/host/.env` 或 CLI；不自动成为应用运行配置 |
| 资源绑定 | D1、KV、R2、EMAIL、Queue | Wrangler 绑定，作为运行时能力使用 |

配置定义记录实际同步目标；只有同时标记 `setupSync` 的项才由 setup 自动同步。`STRIPE_ACCOUNT_ID`、`STRIPE_MODE`、可选 GitHub 徽章 token 等仍需按变量说明手动配置。R2 S3 凭据仅供另行配置的外部工具使用。

## 填写与检查

从所选应用的 `apps/<id>/host/.env.example` 中将需要的值填入同目录 `.env`（starter 即 `apps/starter/host/.env`）。示例说明每项用途、来源、必需条件、目标与生效方式。保存本地文件后，运行：

```sh
pnpm app --app <id> setup --check
pnpm app --app <id> setup
pnpm app --app <id> setup --check
```

根 `pnpm run setup` 固定选择 starter；其他应用使用上面的 `--app` 形式。需要代理时在命令前加 `proxy`。第一次检查列出待办，第二步展示并应用计划，最后再检查结果。`--check` 只读，退出码 2 表示配置尚未完成；pnpm 此时显示 `ELIFECYCLE`。

setup 不发布应用源码。配置准备完成后，检查代码并通过现有 GitHub Actions 流程构建发布。只编辑 `apps/<id>/host/.env` 不会改变线上 Worker 或已有网页构建。已有构建中的 `NEXT_PUBLIC_*` 值仍要重新构建；服务端的公开配置投影保留这些构建值作为回退，Worker 明确配置的值优先。

站点 URL 仍用于构建时常量。更换域名时通过 setup 更新目标并重新构建发布，后台配置页不提供即时切换域名。

## 功能开关

| 开关 | 未设置时 | 作用 |
| --- | --- | --- |
| `FEATURE_GOOGLE_LOGIN_ENABLED` | `true` | 凭据齐全时开放 Google 登录 |
| `FEATURE_GITHUB_LOGIN_ENABLED` | `true` | OAuth App 凭据齐全时开放 GitHub 登录 |
| `FEATURE_OIDC_LOGIN_ENABLED` | `true` | 五项 OIDC 配置有效且齐全时开放单个已配置提供方 |
| `FEATURE_TURNSTILE_ENABLED` | `true` | 凭据齐全时使用验证码；现有测试模式仍跳过验证 |
| `FEATURE_BILLING_CHECKOUT_ENABLED` | `true` | 允许发起新购买或新试用 |
| `FEATURE_API_KEYS_ENABLED` | `true` | 允许 API Key 签发、改权限及 REST/MCP 认证，包括平台内部 Key |

开关仅接受 `true` 或 `false`。无效开关会停用其对应功能并报告原因。`configured` 表示所需配置有效且齐全，`enabled` 还考虑开关；未配置的可选服务不会阻止其他功能加载。部分配置或无效值会产生只包含变量名和原因的诊断。

Google、GitHub 和 OIDC 可分别在 `/admin/config` 暂停并恢复。关闭后登录与账户关联入口隐藏，服务端也拒绝该渠道的新登录、关联和回调；其他渠道保持独立。已有账户关联、浏览器会话和凭据不会被删除，管理员仍可查看账户事实。开启覆盖值不能补齐缺失或无效凭据；恢复“使用部署默认值”后按当前部署配置计算，仍保留版本与操作记录。

OIDC 只支持一个通过部署配置的提供方；`OIDC_PROVIDER_ID` 必须稳定，重新命名会形成不同的账户关联。它不提供按租户发现 issuer、多提供方列表或工作区专属凭据。issuer 与客户端凭据保持私有，前端只接收提供方 ID、显示名称与类型。配置步骤和回调地址见 [认证提供方配置](setup.md#credentials-to-prepare-once)。

关闭新购买后，服务端会拒绝新结账，前端也会隐藏或禁用新购操作。现有付款确认、订阅管理、webhook、续费和履约恢复继续处理。原有 `isBillingEnabled()` 保持计费配置就绪的含义，新购判断使用 `isBillingCheckoutEnabled()`。

关闭 API Key 不删除凭证。浏览器会话和原本获准的 OAuth 调用仍可查看、撤销；重新开启后，尚未过期或撤销的 Key 恢复使用。API Key 认证在关闭时返回 `401 invalid_token`，已认证的浏览器/OAuth 创建或改权限返回 `409 PRECONDITION_FAILED`，必需状态读取失败返回 `503`。用户在 `/settings/api-mcp` 或团队页管理权限，平台在 `/admin/api-keys` 查询和撤销客户 Key；完整规则见 [API Key 体系设计](api/key-system.md)。

以上环境变量提供部署默认值。平台管理员可在 `/admin/config` 的“功能开关”中选择：

- **使用部署默认值**：删除覆盖意图，跟随当前部署配置；历史版本仍保留。
- **开启**：覆盖默认值；服务凭据不齐全时，实际状态仍为停用。
- **关闭**：覆盖默认值，暂停对应功能。

计算规则为 `requested = 数据库覆盖值 ?? 部署默认值`；`enabled` 再考虑服务是否配置齐全，以及验证码的测试模式规则。数据库只保存明确声明的布尔开关，密钥、域名和其他部署配置仍由部署流程管理。

保存必须填写原因，系统同时记录操作者、时间、前后值和版本。多人编辑时会拒绝过期版本，刷新后重新确认。状态与记录在一个 D1 batch 中写入，失败时一起回滚。页面展示最近 30 条记录，历史保存在数据库中。普通成员不能查看或修改。

服务端使用主库会话读取覆盖值，同一 React 请求内复用读取，不使用跨请求 KV 或进程缓存。保存后新请求读取新值；已打开的页面需刷新或导航，不提供实时推送。前端从 `/api/public-config` 获取明确声明的公开投影，响应禁止缓存，避免公共 HTML 缓存保留旧开关。服务端业务入口仍独立校验。数据库不可用时请求失败，不回退到可能开启的部署默认值。

关闭新购买不撤销已经创建的结账记录；这些记录仍能按原请求重试、确认付款和履约。订阅管理、续费和 webhook 不受新购开关控制。

## 服务端与前端如何读取

服务端从 `@xsaas/app/config/server.ts` 调用同步的 `getServerConfig()`，读取部署配置的 `google`、`turnstile`、`billing`、`cloudflare`、`github`、`email`、`cms` 等字段。运营功能判断则 `await getRuntimeFeatures()`（来自 `@xsaas/app/config/features/runtime.ts`），或调用 `flags.ts` 中的异步功能入口；不要从部署默认值判断实际开关。入口组合独立业务模块时，可以传入它所需的配置子集。原始环境读取集中在配置源适配器；框架的 `NODE_ENV` 开发检查保留在原处。

配置源按 Worker 字符串值、显式构建注入的公开值、进程环境值的顺序读取。Worker 显式空值可以清除回退值。服务端在适用的 React 请求上下文中缓存同一次读取，不在模块导入时永久固化缺失凭据，也不提前调用外部服务。

前端使用现有 `usePublicConfigStore()`。公开投影在 [`public.ts`](../apps/starter/config/public.ts) 逐项声明，类型在 [`contracts.ts`](../apps/starter/config/contracts.ts)。不要把整个服务端配置序列化给浏览器，也不要在客户端导入服务端配置模块。

平台管理员可在 `/admin/config` 按“功能开关、外部服务、站点与基础设施、安装引导”查看配置。后台使用 Ant Design 的分类页签、服务卡片、描述列表、表单及变更记录表格；Config 与账单子树共用主题、语言和服务端样式配置。服务卡片先展示状态和待办，再展开变量说明、缺失或无效项、更新位置与生效方式。页面不显示凭据或配置原始值；可编辑的只有已声明开关及其原因。旧 `/admin/debug` 入口重定向到配置页，原始环境转储已移除。配置存在仅代表本地状态，不能证明 Google 登录、Stripe 付款或邮件投递已经成功。

## 增加或修改配置

1. 在 [`definitions.ts`](../apps/starter/config/definitions.ts) 定义变量及用途、来源、验证方式、必需条件、敏感性和同步目标。只有需要 setup 自动同步的项才设置 `setupSync`。
2. 在 `contracts.ts` 和 `resolve.ts` 中增加有类型的字段与解析映射。功能规则集中在 resolver；消费者不重复判断一组环境变量。
3. 如需向浏览器提供配置，在公开契约与 `public.ts` 中明确添加字段；补齐后台说明的各语言文案。
4. 重新生成并核对环境示例；活动变量改变时重新生成 Worker 类型。

新增可运营开关还需在 [`features/contracts.ts`](../apps/starter/config/features/contracts.ts) 声明键，在纯 selector 中定义默认值和就绪关系，并接通服务端业务入口、公开投影及后台说明。持久化协议和并发规则见 [`features/README.md`](../apps/starter/config/features/README.md)。不要另建绕过这套读取和审计规则的开关表。

```sh
pnpm run config:generate
pnpm run config:check
pnpm run cf-typegen
```

`config:generate` 只读取定义与项目目录中的价格名称，写入无凭据的 `apps/starter/host/.env.example`；`config:check` 不修改文件，发现示例过期时返回非零。真实 `.env` 不参与生成。动态 `STRIPE_PRICE_*` 支持复制模板后的自定义商品和加购名称。

纯配置测试覆盖空值、部分配置、无效输入、开关隔离、公开数据和安全诊断。应用边界测试阻止业务代码直接读取 `process.env`。修改消费者时还要运行该功能的回归与仓库要求的相关检查。

## 外部资源入口

管理员在 `/admin/resources` 查找当前项目的资源，配置卡片和相关模块复用同一份服务说明与跳转规则。Cloudflare 资源身份由当前构建选择的 Wrangler 配置派生。可选的 `GITHUB_REPOSITORY`、`GOOGLE_CLOUD_PROJECT_ID`、`GOOGLE_ANALYTICS_PROPERTY_ID`、`GOOGLE_SEARCH_CONSOLE_PROPERTY` 在 Wrangler vars 中填写；`.env` 只供本地读取，setup 不自动同步这些运维字段。GA 使用数字 Property ID，GSC 使用完整域资源或 URL 前缀资源；这些字段不启用采集或验证平台权限。详见[外部资源设计](external-resources.md)。
