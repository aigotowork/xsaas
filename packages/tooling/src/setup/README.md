# 项目初始化工具

`pnpm app --app <id> setup` 是所选应用的资源准备和配置同步入口；`pnpm app --app <id> setup:ui` 为同一流程提供独立的本地 React 工作台。根兼容命令明确选择 Starter。用户从 [START-HERE](../../../../START-HERE.md) 或 [初始化流程](../../../../docs/getting-started/README.md) 开始。

| 位置 | 职责 | 进一步阅读 |
| --- | --- | --- |
| [index.ts](index.ts) / [command.ts](command.ts) | 参数、发现、计划、确认、执行、退出码与恢复 | [操作参考](../../../../docs/setup.md) |
| [command-output.ts](command-output.ts) | CLI 帮助、计划/结果呈现与原生 findings 映射；不执行 setup 操作 | 由 command 传入日志流与报告 |
| `report.ts` / `report-messages.ts` | CLI 与浏览器共用的结构化结果、验证器与中英西文案；`--language en\|zh\|es` 选择 CLI 主要结果语言（默认英文） | 原生 `SetupReport` 契约 |
| `config.ts` / `configuration.ts` | 当前目标、配置来源、保存与私有输入 | [配置说明](../../../../docs/configuration.md) |
| [env-example.ts](env-example.ts) | 根据原生定义、目录键和应用 host 端口生成/检查所选 host 的环境示例 | [应用命令](../application/README.md) |
| `cloudflare.ts` / `billing.ts` / `integrations.ts` / `admin.ts` | 外部服务和首位管理员的原生准备能力 | [接入教程](../../../../docs/getting-started/services/README.md) |
| [cloudflare/](cloudflare/README.md) | Cloudflare 私有 HTTP、资源配置和服务实现；同进程检查状态由 cloudflare.ts 持有 | 先从公共 provider 入口进入 |
| [ui/](ui/README.md) | loopback 会话、任务、计划绑定、现有 CLI 子进程与独立工作区 | [向导设计](../../../../docs/getting-started/wizard-design.md) |
| `environment.ts` / `ui/settings.ts` | 私有执行环境、启动前代理加载、本地配置与逐项密钥查看 | [setup 参考](../../../../docs/setup.md) |
| `ui/preparation.ts` | 固定环境准备命令、浏览器授权与取消 | [接入教程](../../../../docs/getting-started/services/README.md) |
| `tests/` | CLI / provider / 本地 UI 宿主的行为测试 | [测试与检查](../../../../docs/development/testing.md) |

界面不复制 provider 规则；它采集目标，先调用 `--check`，用户核对后对同一目标和配置调用 `--yes`，再引导复查。计划限时且仅用一次；保存配置或授权账户后需重查，报告不等于线上业务验收。凭据使用被忽略的 `.env` 或私有环境；列表只接收存在状态，逐项密钥查看需明确操作。临时管理员密码不进入命令参数、导出或报告。

执行模型为 selected context → 原生绑定/目录/显式 Turnstile 选择与输入校验 → 只读计划 → 确认后的 effects。可选产品缺绑定时不访问该 provider；缺 Turnstile 声明先报需选择，不能从应用名称或任意函数语义推断。未选 billingCatalog 不加载商业目录。GitHub 变量与 Actions token 复用 release-plan 的 canonical prefix；无发布声明仍未具备远程发布条件。UI 导出通过宿主提供的所选命令继续同一应用，不自行推断默认值。

前端在启动时构建到临时目录，独立于 SaaS / Worker 的运行与部署；修改界面后重启 `setup:ui`。其布局、组件、状态和教程渲染各有负责文件，不向应用添加初始化路由。

设计反馈可通过 [Inspection 浏览器扩展](../../../../tools/inspection/README.md)连接中央 Feedback/Context；资源检查和执行结果继续使用下述结构化报告。向导不注入实时状态采集，避免把凭据输入和环境值变成观察数据。

`runSetup({ argv, onReport })` 可观察完整结果快照；宿主仅在内部 `SETUP_UI_REPORT_FD=3` 时从 fd 3 读取每行一个 JSON 的报告，普通输出保留技术信息。报告保留稳定发现 ID、待手动/可自动/可选分类与各项状态，浏览器切换语言无需重跑。执行结果使用实际变更与管理员复查状态；`unknown` 不代表新账户。`CLOUDFLARE_QUEUE_IDS` 来自真实队列的名称/ID 映射，供后台资源目录使用，应应用计划自动同步，无需编造 ID。

`config:generate` 与 `config:check` 使用同一规范应用上下文。Google 和 GitHub 本地 OAuth 回调端口来自 `context.ports.host`，不会假定使用 3000。生成文件中的检查、准备和 Stripe 命令都显式选择应用；私有 `.env` 输入属于该应用的 host。迁移期间仅由控制器重新生成环境示例。
