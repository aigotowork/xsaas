# 续费隔离 fixture 生命周期

由 Sandbox runner、Vite 接入和续费 E2E 消费，为临时项目生成带 ownership 的 wrapper/config，并恢复同一 clock 推进过程。

| 文件族 | 职责 |
| --- | --- |
| [lifecycle.mjs](lifecycle.mjs)、`lifecycle.d.mts`、`lifecycle.test.ts` | 安装、验证、加载和清理 fixture 及生成输出 |
| [renewal.ts](renewal.ts)、[renewal.test.ts](renewal.test.ts) | 按已保存 scope 续接附着、边界、finalization 与付款观察 |
| [config-source.test.mjs](config-source.test.mjs) | Vite 配置阶段加载源码的兼容性 |
| [helper-import.config.mts](helper-import.config.mts)、[helper-import.test.ts](helper-import.test.ts) | 独立配置的原生 helper 导入探针 |
| [unit.config.mts](unit.config.mts) | fixture 生命周期专项测试配置 |

生成文本由 [overlay 源模块](../overlay/README.md)提供，路径边界复用[隔离规则](../../isolation/README.md)。清理校验 ownership，不把执行产物当源码维护。

专项回归须显式选应用：`pnpm app --app <id> test:subscription-renewal` 运行生命周期与续接配置，`pnpm app --app <id> test:subscription-renewal:helper-import` 运行原生 helper 导入配置。现有应用 launcher 与真实命令计划选择这些配置；分析只读取已调用配置的输入，不执行 setup、测试或 Stripe 操作。根同名兼容命令明确选择 Starter。
