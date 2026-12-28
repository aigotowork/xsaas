# 本地启动

> [文档地图](../README.md) → [初始化流程](README.md)

目标是运行所选产品的 host/API，并按需独立开发 Product 与 Admin。推荐 Node **24.5+**、pnpm 和仓库依赖；所有命令从仓库根目录执行。首次体验使用本地绑定与开发数据。

| 应用 | host/API | Product Vite | Admin Vite |
| --- | --- | --- | --- |
| `starter` | `http://localhost:4310` | `http://localhost:4311` | `http://localhost:4312` |
| `example` | `http://localhost:4410` | `http://localhost:4411` | `http://localhost:4412` |
| `fieldnotes` | `http://localhost:4420` | `http://localhost:4421` | `http://localhost:4422` |

端口真源是 `apps/<id>/package.json#xsaas.ports`；表中是当前默认值。根 `pnpm dev` 等命令固定选择 starter，设置 cwd 或 `--project` 不会改选应用。

## 启动顺序

| 步骤 | 操作 | 预期结果 |
| --- | --- | --- |
| 1 | `node --version`、`pnpm --version`，然后 `pnpm install` | workspace 依赖就绪；安装本身不代替生成 |
| 2 | `apps/<id>/host/.env` 不存在时从同目录 `.env.example` 复制；已有文件保留 | 不使用根 `.env` 或另一个应用的私有文件 |
| 3 | 在私有终端用 `openssl rand -base64 32` 生成本地 `AUTH_SECRET`，填入该 `.env`；`NEXT_PUBLIC_SITE_URL` 指向表中 host origin | 密钥至少 32 字符且保持稳定；本地 OAuth 回调使用 host 端口 |
| 4 | `pnpm app --app <id> generate`，然后 `pnpm app --app <id> cf-typegen` | 所选应用的契约/消息消费者与绑定类型就绪；不要手写生成物 |
| 5 | `pnpm app --app <id> db:migrate:dev`，然后 `pnpm app --app <id> db:seed` | 使用该应用声明的历史与种子；本地 D1 位于 `apps/<id>/.cache/cloudflare` |
| 6 | `CLOUDFLARE_VITE_FORCE_LOCAL=true pnpm app --app <id> dev` | Vinext 使用本地绑定；`dev` 内含消息和 Action 准备。仅输入未变且已准备时可用 `dev:host` |
| 7 | 打开所选 host 的 `/`、`/sign-in` 和业务页面 | 确认具体 HTTP/页面结果；Starter 的本地种子提供 `test@test.com` / `password`，可进入 `/dashboard` 与 `/admin` |

`db:seed` 只用于本地开发，不保证任意应用都创建账户。Example 的种子仅检查数据库就绪，不开放注册；公开内容可直接体验，私有开发使用其[真实本地账户准备入口](../../apps/example/tests/fixtures/README.md)。迁移完成且 host 尚未启动时，可通过 `node packages/tooling/src/application/run.mjs --app example -- node apps/example/tests/fixtures/prepare.mjs --state-root /绝对仓库路径/apps/example/.cache/cloudflare` 准备同一可丢弃本地状态；路径必须真实存在并位于所选应用缓存内。该夹具提供 member `test@test.com`、staff `library-staff@test.com`，密码均为 `password`。新产品维护自己的开发数据，不继承这些测试身份。云环境的首位管理员使用 [setup bootstrap](../setup.md#first-platform-administrator)。

## 独立开发 Product 与 Admin

先保持所选 host 运行，再在独立终端分别使用 `pnpm app --app <id> dev:client`、`pnpm app --app <id> dev:admin`。在 Product 端口打开 `/sign-in` 或 `/dashboard`，在 Admin 端口打开 `/admin`；Example 的工作区为 `/dashboard/reading-list`，管理任务为 `/admin/library`，以应用路由为准。

这两个 Vite 入口通过同源代理调用真实 host；它们本身不启动 API 或创建登录账户。登录、租户切换与 staff 权限仍由服务器判断。线上 host 挂载同一份 React 入口并由 Vinext 编译，`.build/client`、`.build/admin` 的独立开发构建不自动成为另一套生产部署。应用输出位于 `.build/`，缓存与本地 D1 位于 `.cache/`，均归所选应用拥有。

## 常见分支

| 现象 / 需求 | 下一步 |
| --- | --- |
| 启动等待 Cloudflare 授权 | 检查是否带了 `CLOUDFLARE_VITE_FORCE_LOCAL=true`；需要真实远程绑定时再登录 Wrangler |
| 端口已监听但页面打不开 | 首次编译需等待；检查具体页面 HTTP 响应和终端错误，不能仅凭端口判断成功 |
| `127.0.0.1` 无法访问 | 使用 manifest 对应的 `http://localhost:<host端口>`，并核对绑定地址 |
| 独立前端页面可见但 API 失败 | 确认同一应用的 host 已启动、代理端口正确；检查实际 API 的登录/Origin/权限结果 |
| Starter 登录要求验证码 | 在本地配置明确关闭 `FEATURE_TURNSTILE_ENABLED` 或使用明确的本地 `APP_TEST_MODE`；核对配置确已进入本地 Worker，勿修改生产值来解决本地登录 |
| 需要实际收邮件或第三方登录 | 进入对应 [服务准备](preparation.md)；本地 OAuth 回调与生产分别配置 |
| 需要清理本地数据 | `pnpm app --app <id> reset` 删除该应用 `.cache/cloudflare` 后重新迁移和执行种子；不会补回 Example 私有账户夹具。只对可丢弃状态使用 |
| 在 Cursor Cloud 启动 | 读 [环境专项说明](../runtime/cursor-cloud-environment.md) |

本地成功后进入 [项目定制](../development/customization.md)。准备云环境读 [setup](../setup.md)与[生产准备](production.md)；生成与检查按 [AGENTS](../../AGENTS.md#check-scope-and-ownership) 的执行范围选择。
