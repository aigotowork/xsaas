# Cloudflare Workers SaaS Template

一套用于快速构建产品的 SaaS 底座，使用 **Vinext + Vite** 在 Cloudflare Workers 上运行 Next.js App Router。内置认证、个人与团队工作区、计费、内容、管理后台，以及共享契约派生的 REST / OAuth / MCP / SDK / CLI。

**第一次使用请读 [START-HERE.md](START-HERE.md)。** 也可以把它交给 AI，让 AI 先确认目标与必要信息，再按步骤带你完成。完整资料从 [文档地图](docs/README.md)按场景进入。

## 先选择目标

| 目标 | 入口 |
| --- | --- |
| 先在本地运行并登录 | [本地启动](docs/getting-started/local-development.md) |
| 从模板创建自己的产品 | [初始化流程](docs/getting-started/README.md)与 [准备信息](docs/getting-started/preparation.md) |
| 用可视化界面准备云环境 | 安装依赖后运行 `pnpm run setup:ui`，打开终端显示的本地地址 |
| 配 GitHub / Google / Cloudflare / Stripe / 邮件 | [逐项接入教程](docs/getting-started/services/README.md) |
| 已有输入，直接操作 CLI | [setup 参数、执行与恢复](docs/setup.md) |
| 开始扩展产品能力 | [文档地图](docs/README.md)、[参与贡献](CONTRIBUTING.md)与 [贡献规则](AGENTS.md) |
| 报告安全问题 | [安全策略](SECURITY.md) |

```sh
# 推荐 Node 24.5+，在仓库根目录运行
pnpm install
pnpm run setup:ui
```

初始化工作台使用独立的 Vite + React、Ant Design / Pro Components、Lucide 与 Motion；支持三语言报告、本地环境变量与代理编辑、可执行准备命令、图文教程、计划审阅、执行、复查和非敏感 AI 交接。它不依赖 SaaS 已完成初始化。先体验本地应用时，使用上面的本地启动教程，不必准备所有云服务。

## 项目结构

目录职责与根配置用途见 [项目结构](docs/development/structure.md)，产品身份、语言、工作区与商业配置见 [定制地图](docs/development/customization.md)。[content/](apps/starter/content/README.md) 保存可发布文章，[docs/](docs/README.md) 保存工程资料，[apps/](apps/AGENTS.md) 保存产品组合，[packages/](packages/README.md) 保存共享实现；工程工具在 [tools/](tools/README.md)，命令编排在 [scripts/](scripts/README.md)，执行记录在 `.controller/`。维护目录入口时遵循 [README 编写指引](docs/engineering-governance/readme-authoring.md)。

多应用共享完整 SaaS server、独立 Vite 客户端与可组合 Admin 的[组合架构](docs/development/application-composition/README.md)与[常见任务配方](docs/development/task-recipes.md)说明如何新增应用和修改共享能力。

应用目标通过 `pnpm app --app <id> <command>` 明确选择，例如 `pnpm app --app starter dev`、`pnpm app --app starter dev:client`、`pnpm app --app starter dev:admin`；新增应用使用 `pnpm app create <id>`（或 `pnpm run app:create <id>`）。根 `pnpm dev` 等兼容命令显式选择 starter。应用缓存与构建分别位于 `apps/<id>/.cache`、`apps/<id>/.build`；共享工具不会从 cwd 猜测产品。

## 能力地图

| 领域 | 提供什么 | 文档 |
| --- | --- | --- |
| 身份与工作区 | Better Auth、密码 / Passkey / OAuth、会话、个人与团队隔离 | [身份](docs/identity/README.md) |
| 计费与权益 | Stripe、订阅、版本产品、额度 / 积分、后台管理 | [计费](docs/billing/README.md) |
| API 与 Agent | 公共/管理契约、OpenAPI、OAuth、REST、MCP 与生成客户端 | [API](docs/api/README.md) |
| 内容与公开站点 | 页面块、CMS / MDX、元数据、sitemap、索引策略 | [公共站点](docs/public-site/README.md)、[SEO](docs/seo/README.md) |
| 管理与运维 | 管理控制台、配置诊断、外部资源、数据库检查 | [后台](docs/admin-console/README.md)、[配置](docs/configuration.md) |
| 邮件与通信 | 认证邮件、平台邮箱、反馈与通知 | [通信](docs/communications/README.md) |
| 分析与营销 | GA4 事件与同意、活动、兑换、推荐与奖励 | [分析](docs/analytics/README.md)、[营销](docs/promotion/README.md) |
| 平台基础 | D1、KV、R2、Queue、缓存、追踪、国际化与质量规则 | [运行时](docs/runtime/README.md)、[数据](docs/data/README.md)、[i18n](docs/i18n/README.md) |
| 开发观察与反馈 | 同一 Inspection 服务和管理工作台，连接主应用、设计工作台及 setup 页面反馈 | [Inspection 接入](tools/inspection/README.md) |

可用范围、默认开关、未启用时行为及验证限制以领域文档和原生契约为准。模板中的参考配置和示例不会自动启用全部服务。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm app create <id>` / `pnpm run app:create <id>` | 从模板创建新应用目录、端口与本地绑定 |
| `pnpm run setup:ui` | 本地可视化初始化工作台 |
| `pnpm run docs:check` | 检查文档地图和领域资料的本地链接 |
| `pnpm run setup --help` | CLI 选项、默认值与退出码 |
| `pnpm run setup --check` | 只读检查当前目标与缺少配置 |
| `pnpm run setup` | 审阅计划后准备资源与部署配置 |
| `pnpm dev` | Vinext 开发服务；纯本地模式见启动教程 |
| `pnpm build` / `pnpm start` | Vinext 生产构建 / 本地生产服务 |
| `pnpm preview` | 构建并预览 Worker |
| `pnpm run config:generate` / `pnpm run config:check` | 生成 / 校验环境变量说明 |
| `pnpm run cf-typegen` | 修改 Wrangler 绑定后生成类型 |
| `pnpm storybook` | 浏览共享组件与交互场景 |
| `pnpm run design-system:workbench` | 本地设计系统工作台：组件预览、主题调整与草稿导出 |
| `pnpm run build:release` | 构建所选应用的 Web、SDK、CLI、离线设计工作台与 Storybook |
| `pnpm run verify:fast` / `pnpm run verify` | 按仓库脚本执行相应质量检查 |

Vinext 是 Cloudflare 基于 Vite 实现的实验性 Next.js API 运行时；保留 App Router、RSC 和熟悉的框架接口。使用本仓库的 Vinext 命令和现有 GitHub Actions 部署流程。setup 准备配置，随后审阅变更并授权发布；配置就绪、已部署和真实业务验证是不同阶段，见 [生产准备](docs/getting-started/production.md)。

项目定制、测试工具与扩展入口分别见 [定制清单](docs/development/customization.md)、[测试说明](docs/development/testing.md)和 [文档地图](docs/README.md)。

## 构建与交付

构建产物由所选应用拥有，统一位于 `apps/<id>/.build/`；实际 SDK/CLI 子目录名由该应用的 client.config.json 决定：

| 路径 | 使用方式 |
| --- | --- |
| `apps/<id>/.build/host/client/`、`apps/<id>/.build/host/server/` | Vinext 静态资源与 Worker，供现有部署流程使用 |
| 所选应用的 CLI 构建目录 | 直接执行 `--help`；只需 Node，无需安装依赖 |
| 所选应用的管理 CLI 构建目录 | 管理端单文件 CLI |
| 所选应用的 public/admin SDK 构建目录 | 可打包安装的 SDK，含类型与 OpenAPI |
| `apps/<id>/.build/design-system-workbench/design-system.html` | 直接用浏览器打开的离线设计工作台 |
| `apps/<id>/.build/storybook/` | 可静态托管的组件与交互文档 |

也可分别运行 `pnpm run build`、`pnpm run build:clients`、`pnpm run build:design-system-workbench` 和 `pnpm run build:storybook`。每项只清理自己的输出目录；SDK、CLI 编译失败保留上一版，目录替换失败会恢复此前输出，工作台构建失败保留上一份可用 HTML。统一构建还会在各 SDK、CLI 目录内生成带版本号的 `.tgz` 交付包；已有构建可单独运行 `pnpm run pack:clients` 打包。统一构建不执行部署或上传 npm。

[客户端说明](packages/README.md)中的产品配置决定 SDK/CLI 的实际目录名。CI 分别留存 `public-api-clients` 和 `internal-api-clients` 下载包；CLI 通过 tarball 保留可执行权限。[设计工作台](tools/design-system-workbench/README.md)与 Storybook 是配套开发工具；线上应用部署仅使用 `apps/<id>/.build/host/client/`、`apps/<id>/.build/host/server/`，工作台和文档由 CI 单独留存为构建产物。

## 许可协议

本项目采用 **PolyForm Noncommercial License 1.0.0**（非商业许可），允许个人学习、研究与非商业使用，商业用途需另行授权；完整条款见 [LICENSE](LICENSE)。上游模板及第三方资产的版权声明与原许可保留在 [NOTICE](NOTICE) 及各对应目录。
