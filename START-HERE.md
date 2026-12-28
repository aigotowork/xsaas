# 从这里开始

这是一套运行在 Cloudflare Workers 上的 SaaS 模板，已经具备账户、个人与团队工作区、计费、内容、管理后台和 API/MCP。你需要先把它变成自己的项目，再接入产品需要的服务。技术栈是 Vinext + Next.js App Router、TypeScript、D1/KV/R2；模块细节按需阅读。

可以直接把本文件交给 AI：**“请按 START-HERE.md 引导我初始化项目，先确认目标和缺少的信息，再逐步执行并验证。”**

## 选择当前目标

| 现在要做什么 | 从哪里开始 | 完成后得到什么 |
| --- | --- | --- |
| 先看看项目能否运行 | [本地启动](docs/getting-started/local-development.md) | 能打开页面并登录的本地环境 |
| 用这个模板创建自己的产品 | [初始化流程](docs/getting-started/README.md) → [准备信息](docs/getting-started/preparation.md) | 明确的项目身份、服务选择和执行顺序 |
| 在同一仓库新增独立产品 | [选择产品开发方式](docs/getting-started/README.md#先区分两种产品开发方式) | 独立应用身份、装配、数据历史与交付目标 |
| 希望通过界面完成初始化 | 安装依赖后运行 `pnpm app --app <id> setup:ui`，打开终端显示的本地地址 | 所选应用的项目信息、只读检查、执行计划和结果 |
| 准备部署 | [生产准备](docs/getting-started/production.md) → [setup 操作参考](docs/setup.md) | 已准备的资源和部署配置，随后由 GitHub Actions 发布 |
| 定制某个模块 | [文档地图](docs/README.md) | 模块入口、相关领域和负责的源代码 |

```mermaid
flowchart LR
    A[选择目标] --> B[准备当前阶段的信息]
    B --> C[本地运行]
    C --> D{需要云环境?}
    D -->|稍后| E[开发产品功能]
    D -->|现在| F[检查并审阅初始化计划]
    F --> G[执行 setup 并复查]
    G --> H[GitHub Actions 发布]
    H --> I[验证登录 邮件和所选服务]
```

先确定应用 ID：`starter` 是完整 SaaS，`example` 是独立的精简产品参考。根 `pnpm dev`、`pnpm run setup` 等命令固定选择 starter；`--project` 只更改所选应用的资源项目名，不会创建应用或切换目录。配置与私有 `.env` 属于 `apps/<id>/host/`，宿主与产品/Admin 端口由应用 manifest 声明，见[本地启动](docs/getting-started/local-development.md)。

## 交给 AI 的执行约定

Read [AGENTS.md](AGENTS.md), then [the Agent workflow](docs/getting-started/agent-workflow.md). Establish the user's current goal and inspect existing nonsecret configuration before asking questions. Load only the documents selected by the current scenario in [the document map](docs/README.md). Ask for decisions in small groups, explain recommended defaults, and reuse answers already given. Keep credentials in private inputs; do not request them in chat. Follow the existing setup plan/confirmation and deployment authorization. Report the current stage, observed result and next action; distinguish configuration readiness, deployment and verified product behavior.

本文件只负责分流。命令与恢复规则由 [setup 参考](docs/setup.md)负责，配置含义由 [配置说明](docs/configuration.md)负责，完整文档关系由 [文档地图](docs/README.md)负责。
