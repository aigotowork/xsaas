# 独立 SDK / CLI 消费验证

这里保留两种消费边界：真实 Worker/D1 权限场景，以及 Example 发行包脱离仓库后的 SDK/CLI 使用。两者均由显式命令选择，不由普通 E2E 配置自动发现。

| 文件 | 职责 |
| --- | --- |
| [api-key-cli.test.mjs](api-key-cli.test.mjs) | 从 OpenAPI 派生命令/flags，执行 CLI 并核对读取、拒绝和团队隔离 |
| [api-key-cli.fixture.mjs](api-key-cli.fixture.mjs) | 为既有本地预览准备并清理用户、团队、membership 和凭据 |
| [example-clients.test.mjs](example-clients.test.mjs) | 安装实际 Example 公共归档，验证仓库外 SDK 导入/类型、独立 CLI 直接执行及真实 loopback HTTP 响应 |

Worker 场景要求调用方提供预览地址与仓库外 fixture 路径；保留 API Key scope、个人/团队 audience 及实际 D1 断言。纯生成/分发与 Starter 消费回归见[packages 测试](../../packages/tests/README.md)，检查层次见[测试说明](../../docs/development/testing.md)。

Example 使用所选应用 manifest 的 `publishConfig.directory` 和目录内现有归档，包名、版本、bin、品牌及环境前缀均来自原生配置。测试要求生成、构建与打包已完成且输入稳定；缺少或过期产物直接失败，不在测试中重建或修改发行目录。测试在仓库外、空 npm cache 中执行离线安装，复用 [detachedEnvironment](../../packages/tests/consumer-environment.mjs) 清除应用选择与仓库 resolver，SDK 子进程使用实际包名导入，声明编译使用已有 codegen TypeScript。

归档保真核对完整安装文件集合及每个文件的来源字节。构建目录没有本地许可文件时，`pnpm pack` 原生继承 workspace 根的 `LICEN{S,C}E{,.*}` 文件；测试把这些文件映射到真实根源文件参与完整比较，不跳过 LICENSE，也不允许额外文件、依赖或软链。

由集成负责人通过既有应用 launcher 和 120 秒监督器运行：

```sh
node packages/tooling/src/application/run.mjs --app example -- node scripts/checks/run.mjs 120 node --test --test-concurrency=1 tests/consumers/example-clients.test.mjs
```

验收覆盖完整 article JSON、REST 时间的原始 ISO 字符串、匿名操作不读取 token / 不发送 Authorization、429 Problem 与无自动重放，以及安装后和独立复制 CLI 的 version/help/直接执行。HTTP fixture 只证明实际生成包的传输与消费行为；Example 原生服务、发布过滤、D1 和生产入口仍由其真实应用验收负责。不要用 Starter 的认证操作替代 Example 的 `listExampleArticles`，也不要将 REST 时间改成 RPC 的原生 Date。
