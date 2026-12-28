# 初始化流程

> [文档地图](../README.md) · [简短入口](../../START-HERE.md)

初始化的目标是把模板变成一个可以运行、可以维护的新产品。先完成当前阶段所需的准备；第三方服务可以按产品需要逐个接入。

## 先区分两种产品开发方式

| 方式 | 起点与身份 | 应用选择 |
| --- | --- | --- |
| 复制或 fork 仓库，定制一个产品 | 保留 `apps/starter` 的完整 SaaS 装配，修改该应用的品牌、契约选择与部署身份；根 workspace 包名不是产品名 | 可保留 `xsaas.id: "starter"`；`xsaas.projectName`、站点名称、域名和 SDK/CLI 身份分别配置 |
| 在同一仓库新增产品 | 参考 [Example](../../apps/example/README.md) 的完整应用边界，在 `apps/<id>` 建立自己的输入与装配；共享实现继续来自 `packages/` | `package.json#xsaas.id` 必须与目录 ID 一致；选择独立端口、资源、cookie、数据历史和发布目标 |

使用脚手架命令在同一仓库新增应用，自动从参考应用复制源输入（排除 `.env`、`.cache`、`.build`、`generated/`、`release.json` 与生成客户端包），分配不冲突端口、重写 manifest/Wrangler/客户端身份并登记到根 `tsconfig.json`：

```sh
pnpm app create <id> [--from example|fieldnotes] [--name "Display Name"] [--ports-base <num>] [--dry-run]
# 等价于
pnpm run app:create <id>
```

不要复制共享基座实现或把 `--project` 当作新增应用命令。脚手架完成后继续核对以下配置：

| 顺序 | 拥有者与实际操作 | 完成条件 |
| --- | --- | --- |
| 1. 应用身份 | 更新应用与 host/client/admin/server 的 workspace 包名、manifest 的 `id`、`projectName`、`ports` 和脚本；接入根 `tsconfig.json` references | `pnpm app --app <id> ...` 能选到该应用；未知 ID 或 manifest 不匹配在启动前拒绝 |
| 2. 产品与能力 | 修改 `config/`、`messages/`、`content/`、`public/` 及 `clients/client.config.json`；按[定制地图](../development/customization.md)核对具体拥有者 | 品牌、语言、cookie、API key 前缀与消费者身份不归属于参考产品；定制地图中的 starter 路径按当前应用定位 |
| 3. 原生装配与历史 | 由 `server/contracts.ts` 选择 public/admin/browser 图，`server/` 组合实际服务，`client/` 与 `admin/` 选择功能；维护 `db/schema.ts`、Drizzle 目标与自有历史 | 服务端进程内调用共享 service，浏览器用生成 HTTP；不通过空实现假装安装能力。复制参考历史后保持 SQL/snapshot 身份，新增 DDL 遵循[迁移规则](../data/migrations.md) |
| 4. 本地开发 | 依赖变化后安装；生成所选应用的消费者与 Worker 类型，迁移本地 D1；按[本地启动](local-development.md)先 host 再 Product/Admin | 三个入口读写同一所选 host，私有场景使用真实账户与权限 |
| 5. 云准备与交付 | 声明实际 bindings、明确 Turnstile 选择，使用所选应用的 setup UI/CLI；按[生产准备](production.md)建立发布声明与应用 CI 目标 | setup 复查、正式发布计划与真实业务验收分别有结果；新增应用不会自动继承 starter 的发布权限 |

精确选择和命令见[应用工具](../../packages/tooling/src/application/README.md)。`pnpm app --app <id> generate` 派生所选契约的 i18n、Actions/HTTP、OpenAPI、SDK/CLI；不手改生成物。共享契约变更同时按[Agent 工作流](agent-workflow.md#shared-contract-changes-and-release-preparation)处理受影响应用。

## 阶段与完成条件

| 阶段 | 用户决定 | AI / 工具完成 | 通过条件与下一步 |
| --- | --- | --- | --- |
| 1. 明确目标 | 本地体验、fork 定制或同仓库新增应用 | 读取所选 manifest 与非敏感配置，确定应用 ID 和能力 | 目标清楚 → [准备信息](preparation.md) |
| 2. 本地运行 | 本地是否需要真实邮件和 OAuth | 安装依赖、准备所选 host 环境、迁移和应用自有开发数据 | 页面可用；涉及私有功能时真实账户可登录 → [本地启动](local-development.md) |
| 3. 项目定制 | 品牌、域名、语言、工作区模式、服务选择 | 修改有明确负责位置的配置与内容 | 变更可审阅 → [项目定制](../development/customization.md) |
| 4. 云端准备 | 确认账户、域名、仓库、邮件和管理员 | 只读检查、展示计划，确认后调用 setup | 没有未解释的必要前置项 → [生产准备](production.md) |
| 5. 发布 | 审阅变更并授权发布 | 按仓库规则检查，由 GitHub Actions 发布 | 工作流与目标 Worker 版本可核对 |
| 6. 业务验证 | 选择首批启用的能力 | 验证实际登录、邮件、支付等结果 | 所选业务闭环成功；记录尚未启用的能力 |

```mermaid
stateDiagram-v2
    [*] --> Goal
    Goal --> Local: 本地体验
    Goal --> Prepared: 已有本地环境
    Local --> Prepared: 页面与登录验证
    Prepared --> Inspect: 补齐云端必要信息
    Inspect --> Prepared: 缺少输入或账户操作
    Inspect --> Review: 计划可审阅
    Review --> Apply: 确认目标与影响
    Apply --> Inspect: 完成或中断后复查
    Inspect --> Deploy: 配置就绪且授权发布
    Deploy --> Verify: Actions 发布成功
    Verify --> [*]: 所选业务验证通过
```

## 从界面开始

安装 Node **24.5+** 与 pnpm，在仓库根目录运行：

```sh
pnpm install
pnpm app --app starter setup:ui
```

将示例的 `starter` 换成已存在的目标 ID。打开终端显示的 loopback 地址；向导内的项目名不能切换应用，切换时关闭并以新的 `--app` 重启。向导分为项目信息、检查与计划、执行结果；真实检查和执行复用 `packages/tooling/src/setup/`。凭据沿用 `apps/<id>/host/.env` 或启动向导的环境；首位管理员密码可通过隐藏输入临时提供。结果列出原始 setup 报告和下一步，配置就绪后仍需发布和业务验证。

命令行用户直接使用 [setup 参考](../setup.md)。AI 用户先读 [Agent 工作流](agent-workflow.md)。向导的边界、状态和后续扩展见 [向导设计](wizard-design.md)；配置的来源和生效时机见 [配置说明](../configuration.md)。
