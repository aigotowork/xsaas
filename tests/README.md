# 跨模块测试与共享夹具

这里承载共享基座的跨域验证和 canonical 测试支持。实现旁的单元测试继续与源码共置，产品旅程属于 `apps/<app>/tests/`；根配置通过[显式应用上下文](../packages/tooling/src/application/context.mjs)选择输入与隔离输出。

| 路径 | 职责 |
| --- | --- |
| [unit/](unit/README.md) | 目标/输出隔离、数据库历史和实际浏览器闭包/双入口 |
| [fixtures/](fixtures/README.md) | Node/Worker 共享依赖、数据和运行时替身的唯一实现 |
| [integration/](integration/README.md) | 真实 workerd、D1/KV/R2、原生服务与协议 admission |
| [e2e/](e2e/README.md) | 所选应用的构建、隔离 D1、预览和清理生命周期 |
| [consumers/](consumers/README.md) | 已构建 CLI 对真实本地 Worker/D1 的消费 |
| [vinext-test-runtime.ts](vinext-test-runtime.ts) | Next 公共 API 的 Vinext 测试 alias，并拒绝 Next 内部运行时 |

Starter 保留全部 shared/application 默认发现；[example 消费场景](../apps/example/tests/README.md)仅验证实际选中的服务、契约和界面，使用显式 consumer 配置且禁止空发现通过。产品旅程分别见 [starter E2E](../apps/starter/tests/e2e/README.md)和[初始化向导](../apps/starter/tests/setup-ui/README.md)。

应用 unit 与 integration 配置通过异步工厂从显式上下文的 `configRoot` 加载原生内容源，再将 alias 交给运行时。Vite 评估配置时尚未安装这张 alias 表，不能在根配置顶层静态导入 `@xsaas/app/*`。共享构建插件、reader 和原生内容源的 file URL 都通过 [Node 启动边界](../scripts/checks/native-import.mjs)加载：`createRequire` 原生加载小型 CommonJS 模块，其中的异步 ESM 导入不依赖配置工厂调用前已关闭的 Vite runner；原生 launcher 仍负责唯一的目标解析。[生命周期回归](../scripts/checks/native-import.test.mjs)覆盖实际 consumer 配置和 runner 关闭后的异步加载、缓存与缺失模块错误。consumer integration 必须等待基础 integration 工厂完成后再选择场景，E2E 生命周期复用同一包加载边界。

改测试前读[本地 Agent 路由](AGENTS.md)和[测试说明](../docs/development/testing.md)；执行预算与监督由[检查入口](../scripts/checks/README.md)拥有。Fixture、静态图和受控外部 provider 不等于真实云端或支付验收。
