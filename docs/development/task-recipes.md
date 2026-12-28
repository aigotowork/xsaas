---
schema: document
description: 常见任务的一页式文件、命令与验证路径
status: active
---

# 常见任务配方

> [文档地图](../README.md) → [开发与验证](README.md) · [项目结构](structure.md)

本页把最常见的改动压缩成可执行步骤。规则以 [AGENTS](../../AGENTS.md) 为准，精确接口以源码契约和各自领域 README 为准。所有应用命令都从仓库根目录运行，并用 `--app <id>` 选择应用（`starter`、`example`、`fieldnotes`）。

## 先找拥有者

| 要改什么 | 拥有者 |
| --- | --- |
| 业务规则、生命周期、条件写入 | `packages/saas-server/src/modules/<domain>/` 或应用 `apps/<id>/server/` |
| 操作身份、输入输出与准入 | `packages/saas-server/src/contracts/{public,admin,browser}/` 或应用 `apps/<id>/contracts/` |
| 实现绑定与 HTTP 适配 | `packages/saas-server/src/runtime/http/` 或应用 `server/` |
| 应用组合与依赖提供 | `packages/saas-server/src/composition/`、应用 `server/`、`apps/<id>/server/contracts.ts` |
| 产品身份、能力选择、语言、商业定义 | 所选应用 `apps/<id>/config/`、`catalog/`、`messages/` |
| 页面、RSC、路由与 Worker 入口 | `apps/<id>/host/` |
| React 产品界面与可组合管理界面 | `apps/<id>/client/`、`apps/<id>/admin/` 与 `packages/saas-client/`、`packages/saas-admin/` |
| 共享运行时适配 | `packages/saas-vinext/`、`packages/saas-cloudflare/`、`packages/ui/`、`packages/i18n/` |

不确定时先读 [项目结构](structure.md) 与所选应用 README；应用之间互不回退，共享包不硬编码 `starter`。

## 加一个公开 REST / MCP / SDK / CLI 操作

1. 在 `packages/saas-server/src/contracts/public/<domain>.ts` 用 `publicOperation` 声明：显式 `serverAction: false | "<module>"`、`operationId`、`method`、`path`、`scope`、`audience`、`description`、`input`、`output`。输入字符串和数组必须写上限（见 [字段规则](../../packages/saas-server/src/contracts/schemas/fields.ts)）。
2. 新 scope 加入 `packages/saas-server/src/runtime/operation/scopes.ts`，并同步其 API Key / OAuth / 管理界面消费者。
3. 在 `packages/saas-server/src/runtime/http/routes/<domain>.ts` 用 `implement(contract).router(...)` 绑定实现；handler 只调用领域 service。
4. 在 `packages/saas-server/src/contracts/public/index.ts` 的 `publicContractDomains` 注册一次（应用自有领域则注册在 `apps/<id>/server/contracts.ts`）；提供 `contextProviders` 或 `createContext`。
5. 运行 `pnpm app --app <id> generate`（依次生成 i18n、Actions、OpenAPI、SDK/CLI），不要手改 `apps/<id>/generated/` 与 `apps/<id>/clients/`。
6. 新错误码需在 `docs/api/errors` 的每个 locale catalog 增加一行；调用方可处理的拒绝写入 `packages/saas-server/src/runtime/operation/error-details.ts`。公开面变化时更新 `packages/saas-server/src/modules/content/llms.ts` 与 `apps/<id>/host/src/app/sitemap.ts`。
7. 参考：[API 扩展指南](../api/extending.md)、[契约迁移](contract-driven-migration.md)。

## 加一个私有浏览器操作或 Server Action

1. 在 `packages/saas-server/src/contracts/browser/<domain>.ts`（应用自有则 `apps/<id>/contracts/`）用 `browserOperation` 声明。需要框架 Action 时给 `serverAction: "<module>"`；只需要浏览器 HTTP 时用 `serverAction: false` + `browserHttp: true`。
2. 在 `packages/saas-server/src/runtime/http/browser/operations/<domain>.ts` 或应用 `server/` 绑定 `implement(contract).router(...)`。
3. 在 `browserContractDomains` 注册一次：共享领域用 `packages/saas-server/src/contracts/browser/index.ts`，应用领域用 `apps/<id>/server/contracts.ts`；按需声明 `contextProviders`、`createContext`、`onSuccess`、`capability: "cms"`。
4. 运行 `pnpm app --app <id> generate`；客户端从 `@xsaas/app/generated/actions/<module>.ts` 导入，纯 SPA 使用生成的浏览器 HTTP 投影。表单用 `react-hook-form` + `zodResolver`，通用反馈用 `useAppAction`。
5. 不要在页面里新增转发 Action、重复注册表或只服务私有 Action 的 HTTP 端点。参考：[契约迁移](contract-driven-migration.md)、[API 指南](../api/README.md)。

## 加一个管理端操作

- 管理面 bearer API：在 `packages/saas-server/src/contracts/admin/<domain>.ts` 用 `adminOperation` 声明，绑定到 `packages/saas-server/src/runtime/http/admin/routes/`，在 `adminContractDomains`（`packages/saas-server/src/contracts/admin/index.ts`）注册一次，并运行所选应用 `generate`。管理面有独立 scope、文档与 `/api/admin/v1`、`/mcp/admin`，不要混入公开面。
- Admin 页面私有 cookie 操作：用 `browserOperation` + `auth: "admin"`，无需升级为管理 bearer API。
- 参考：[API 内部原理](../api/internals.md)、[管理后台](../admin-console/README.md)。

## 加一个页面

1. 框架页面放在 `apps/<id>/host/src/app/[locale]/...`；登录后页面放在 `(app)/` 下。公开页面把 `[locale]` 传给 `getTranslator`；登录后路由与 Server Action 使用 `@xsaas/saas-vinext/i18n/server.ts`。
2. 根布局只能是 `apps/<id>/host/src/app/[locale]/layout.tsx`，不要创建 `app/layout.tsx`。
3. blog/docs 之外的静态公开页面加入 `STATIC_PUBLIC_ROUTES`（`apps/<id>/config/constants/public-site/public-routes.ts`）；`app/[locale]/` 外的机器端点要在 `NON_LOCALIZED_PATH_SEGMENTS` 登记。
4. 复杂客户端工作区沿用所选应用的 client/admin 入口与生成调用，不新增页面局部数据获取。
5. 参考：[渲染与导航](../runtime/rendering-and-navigation.md)、[i18n 路由](../i18n/routing.md)。

## 加表或改字段

1. 修改 `apps/<id>/db/schema.ts`（或它引用的领域 storage schema）。不要写数据库级默认值；新列可空且不加约束；优先 `index()`/`uniqueIndex()`。
2. 运行 `pnpm app --app <id> db:generate <MIGRATION_NAME>`。共享领域 schema 被多个应用使用时，对每个选择它的应用分别生成迁移。
3. **必读**生成的完整 SQL 与 snapshot diff：出现 `CREATE TABLE __new_*`、`INSERT INTO __new_* ... SELECT`、`DROP TABLE`、`PRAGMA foreign_keys=OFF`、或 `DROP COLUMN`/`ADD COLUMN` 成对出现，立即停止并修 drift；不要手改 SQL 绕过。
4. 一次提交只保留一个新迁移；需要合并时删除增量文件、重新生成，并重置本地 dev DB。
5. 本地应用：`pnpm app --app <id> db:migrate:dev`；`pnpm app --app <id> reset` 只用于可丢弃状态。
6. 参考：[数据库与迁移](../data/migrations.md)。

## 改文案或翻译

1. 修改所选应用 `apps/<id>/messages/en/<namespace>.json`（源语言）以及每个已声明 locale 的对应文件，保持同一逻辑 namespace 与 ICU 参数。
2. 运行 `pnpm app --app <id> i18n:generate` 与 `pnpm app --app <id> i18n:check`；按 [messages README](../../apps/starter/messages/README.md) 与 [翻译审阅](../i18n/translation-review.md) 更新审阅 ledger。
3. 机器响应、标识符、日志和用户内容不翻译；新校验错误使用 key 并加入每个 locale 的 `Client.Validation`。

## 修改共享能力

1. 在 `packages/saas-server/src/modules/<domain>/` 改业务规则与契约；需要时更新 `packages/saas-server/src/composition/<domain>/`。
2. 用 `grep -n "<domain>" apps/*/server/contracts.ts` 找出实际选择该领域的应用；共享声明不会自动安装到未选择它的应用。
3. 对每个受影响应用运行 `pnpm app --app <id> generate`，并更新真实调用方与测试。
4. 保持既有 `operationId`、scope、授权、输出与错误语义；不兼容变更按显式消费者迁移处理。

## 新增一个应用

使用内置脚手架命令创建新应用目录 `apps/<id>`：

```sh
pnpm app create <id> [--from example|fieldnotes|starter] [--name "Display Name"] [--project-name <name>] [--ports-base <num>] [--dry-run]
# 或
pnpm run app:create <id>
```

脚手架会自动排除 `.env`（保留 `.env.example`）、`.cache`、`.build`、`node_modules`、`.wrangler`、`generated/`、`release.json`、模板专属闭环测试及生成客户端包，并自动重写 `apps/<id>/package.json#xsaas`（`id`、`projectName`、不冲突 `ports` 与脚本）、`{host,client,admin,server}/package.json`、`host/wrangler.jsonc` 本地绑定（强制 `remote: false` 且保持 `KV_STORE`/`OAUTH_KV` 共用命名空间 ID）、`config/constants.ts` 站点与 Cookie 名称、`clients/client.config.json` 与根 `tsconfig.json` references。随后按 [初始化流程](../getting-started/README.md) 完成定制：

1. 修改 `config/`、`messages/`、`content/`、`public/` 及 `clients/client.config.json`；按[定制地图](customization.md)核对品牌、语言、cookie、API Key 前缀与部署身份。
2. 在 `apps/<id>/server/contracts.ts` 选择 public/admin/browser 契约图；在 `server/` 组合实际服务；维护 `db/schema.ts` 与自有迁移历史。
3. 运行 `pnpm install`、`pnpm app --app <id> config:generate`、`pnpm app --app <id> generate`、`pnpm app --app <id> cf-typegen`、`pnpm app --app <id> db:migrate:dev`。
4. CI 矩阵由 `packages/tooling/src/operations/ci-matrix.mjs` 自动发现 `apps/*`，无需手改 `.github/workflows/deploy.yml`；要独立发布时只需补 `apps/<id>/release.json` 与 Wrangler 云端资源。参考：[生产准备](../getting-started/production.md)。

## 验证与排查

| 场景 | 命令 |
| --- | --- |
| 改了代码或测试 | `pnpm check:changed --file <实现> --file <测试>` |
| 只跑指定单测 | `pnpm test:unit <测试路径>` |
| 文档链接与入口 | `pnpm run docs:check` |
| 结构/治理规则 | `pnpm run check:structure`、`pnpm run check:governance` |
| 生成物是否最新 | `pnpm app --app <id> generate:clients --check`（或按生成器 `--check`） |
| 真实 D1/KV/Queue 行为 | 写/跑 `tests/integration/` 下的受影响文件 |
| 用户流程、路由、认证 | 跑受影响的 `apps/<id>/tests/e2e/` 或 `tests/e2e/` 文件 |

全量 lint/typecheck/unit、构建与浏览器矩阵由最终集成负责人或 CI 运行，见 [检查范围与归属](../../AGENTS.md#check-scope-and-ownership)。完整检查命令以根 [package.json](../../package.json) 为准。

常见坑：

- 根 `pnpm dev`、`pnpm run setup`、`pnpm db:generate` 等兼容命令固定选择 `starter`；操作其他应用一律加 `--app <id>`。
- 不要手改 `generated/`、`clients/`、`worker-configuration.d.ts` 或 SQL 迁移文件。
- 不要从 cwd、第一份 Wrangler 资源或 starter 路径推断目标应用。
- 历史执行记录在 `.controller/`，默认搜索已排除；只用于追溯证据，不是当前任务指令。
