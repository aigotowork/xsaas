# 初始化工具测试

由根 unit 配置发现的 Node 测试，验证 setup 命令、provider 编排、本地工作台宿主与结构化报告。外部服务行为通过测试输入或替身控制。

| 文件族 | 职责 |
| --- | --- |
| [command.test.mjs](command.test.mjs)、`runtime.test.mjs` | 参数、计划、确认、执行及命令运行环境 |
| [config.test.mjs](config.test.mjs)、`configuration.test.mjs`、`env-example.test.mjs` | 配置解析、保存与环境说明生成 |
| [cloudflare.test.mjs](cloudflare.test.mjs)、`billing.test.mjs`、`integrations.test.mjs`、`stripe-cli.test.mjs` | 外部服务适配与 CLI 边界 |
| [admin.test.mjs](admin.test.mjs)、`admin-recovery.test.mjs` | 首位管理员准备与恢复 |
| [report.test.mjs](report.test.mjs) | 报告契约、状态和三语言输出 |
| [ui.test.mjs](ui.test.mjs)、`ui-operator.test.mjs`、`guide.test.mjs` | loopback 宿主、操作路径与教程 |
| [preparation.test.mjs](preparation.test.mjs)、`settings.test.mjs` | 固定准备命令及本地设置/密钥披露 |
| [selection.test.mjs](selection.test.mjs) | Starter/Example 真实应用导入、未选目录隔离、所选帮助命令与 GitHub 命名空间 |

运行与真实服务验收的区别见[setup 入口](../README.md)和[测试说明](../../../../../docs/development/testing.md)。

配置测试保留原生应用解析和 manifest 读取；写入用例仅按所选 Wrangler/constants 的精确路径提供内存内容，所有写入由替身记录。不要用全局空读取或通配 `package.json` 内容覆盖应用身份；输出路径、manifest 身份和原有 JSONC/常量断言必须保留。

Native subprocess tests use `applicationEnvironment` from the canonical launcher, the selected repository root and the actual tooling entry URLs. The restart fixture passes only selected resolution/report inputs into its private environment; its temporary `.env`, stdin, proxy startup, fd3 and exit-status assertions remain independent of workspace credentials. The billing import fixture permits native package metadata reads while refusing environment, deployment and other runtime file reads.

The environment-example fixture links actual shared packages and selected read-only config into a disposable workspace, copies the native app identity and owns only its temporary host inputs. It invokes the real tool and checks that the real application's example stays unchanged. Guide coverage exercises actual image serving over loopback, including media types, bytes, missing files and rejected file paths.
