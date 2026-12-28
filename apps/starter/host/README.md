# Starter 生产宿主

为所选应用提供公开 SSR、SEO、认证页面、原生机器路由和 Cloudflare Worker 入口。业务工作区与后台通过同一套 React 应用入口挂载，独立 Vite 与生产宿主共用这些入口。

启动器显式选择应用；Vite 从应用上下文取得路径、端口、公共资源及输出位置。产品配置和数据库历史由相邻的应用工作区拥有。

Vite 先加载配置模块，再应用配置返回的别名。[vite.config.ts](<vite.config.ts>) 因此在取得显式应用上下文后，通过原生文件 URL 加载该应用的内容配置；应用源码继续使用统一别名。

Vinext 的 `appDir` 接收包含 `app/` 和 `pages/` 的父目录，本宿主显式传入 `host/src`，由原生 App Router 检测注册 RSC、资产 manifest 和 React 运行时优化。

| 路径 | 职责 |
| --- | --- |
| [src/](<src/README.md>) | 本地化路由、公开内容和请求代理 |
| [tests/](<tests/README.md>) | Worker 分流与追踪接入回归 |
| [vite.config.ts](<vite.config.ts>) | 组装 Vinext、Cloudflare、内容、别名和应用输出 |
| [共享开发输入](<../../../packages/tooling/src/build/host-development-runtime.ts>) | 原生 dev 的隔离路径选择与文件系统边界 |
| [next.config.ts](<next.config.ts>) | 框架图像尺寸、缓存与 Action 请求约束 |
| [worker-entrypoint.ts](<worker-entrypoint.ts>) | 绑定共享 Worker 的薄入口 |
| [wrangler.jsonc](<wrangler.jsonc>) | 部署绑定、事件、静态资源与迁移位置 |
| [.env.example](<.env.example>) | 宿主环境输入示例 |
| [virtual-modules.d.ts](<virtual-modules.d.ts>) | 构建虚拟模块的类型入口 |
| [worker-configuration.d.ts](<worker-configuration.d.ts>) | Wrangler 生成的绑定类型 |
| [package.json](<package.json>) | 宿主依赖与命令入口 |
| [tsconfig.json](<tsconfig.json>) | 宿主 TypeScript 工程边界 |
| [AGENTS.md](<AGENTS.md>) | 宿主维护约束和跨包导航 |

选择执行边界看[渲染与导航](<../../../docs/runtime/rendering-and-navigation.md>)；共享适配器从[saas-vinext](<../../../packages/saas-vinext/README.md>)和[saas-cloudflare](<../../../packages/saas-cloudflare/README.md>)进入。

本地隔离运行使用以下 Node 启动进程变量；它们不是 Worker/runtime 配置字段，不进入 `config:generate` 拥有的 `.env.example`，也不上传为 Worker vars 或 secrets。构建和 preview 忽略这两个覆盖入口，未设置时保留应用上下文默认路径。

| 启动输入 | 作用 |
| --- | --- |
| `XSAAS_DEV_STATE_ROOT` | 覆盖本地资源持久化基目录；Cloudflare 插件追加原生 `v3` 子目录 |
| `CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH` | 原生插件的隔离 Wrangler 配置入口；既有 checkout/renewal fixture 优先级保留 |

覆盖值须为所选应用 `.cache` 内的绝对严格后代路径；现存祖先的实际文件系统落点同样受限，拒绝重定向的缓存根和越界/悬空符号链接。验收 fixture 可在 `.cache/standalone/<run>/` 放置原生 Wrangler 配置及相邻的合成 `.dev.vars`，将 `main`、assets 和 migrations 解析到应用的实际绝对路径。开发者的宿主 `.dev.vars` 和默认资源状态不参与该 fixture。Worker 变量继续使用原生 Wrangler 配置或该目录的 `.dev.vars`；原生 `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` 仅在没有优先 `.dev.vars` 时供给进程变量。
