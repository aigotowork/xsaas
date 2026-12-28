# 共享 E2E 生命周期

为根 [E2E 配置](../../vitest.e2e.config.ts)和应用内薄入口提供同一生产预览生命周期。产品场景分别属于 [Starter](../../apps/starter/tests/e2e/README.md)和 [Example](../../apps/example/tests/e2e/README.md)。

实际独立 Vite 开发行为由[独立验收入口](standalone/README.md)启动原生 host/client/Admin，另有专用配置与隔离状态；生产预览和源码闭包不替代这项验收。

| 文件 | 职责 |
| --- | --- |
| [environment.mjs](environment.mjs)、[environment.d.mts](environment.d.mts) | 所选 host 的构建复用、端口/超时、真实本地迁移/seed、预览与后代清理 |
| [global-setup.ts](global-setup.ts) | 一次执行内准备并启动预览，失败和 teardown 回收；复用既有 Sandbox 显式 opt-in |

[应用上下文](../../packages/tooling/src/application/context.mjs)拥有输入路径、端口和输出；E2E 状态位于 `apps/<app>/.cache/e2e/`，与开发 Cloudflare 状态分开，构建位于该应用 `.build/host/`。现有 SQL 历史、超时、并发和资源预算不因迁移缩减。

只在输入指纹和必需产物都匹配时复用构建；生成/构建失败或构建中输入改变必须失败。每次调用仍重置本次隔离 D1 并启动新预览。缓存预热从所选 host 实际声明的机器路由派生；不要求最小应用拥有 Starter 的 llms/sitemap 能力。

入口接受显式所选应用，根兼容命令选择 Starter。执行层次、稳定输入和监督见[检查入口](../../scripts/checks/README.md)；真实服务/资源绑定由应用配置拥有，不能在测试框架中维护另一份产品能力清单。
