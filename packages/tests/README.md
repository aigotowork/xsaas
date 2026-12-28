# 客户端生成与分发测试

Node 原生测试验证 OpenAPI 到 SDK/CLI 的生成语义，以及脱离仓库后的实际消费。根 `test:clients` 明确选择 Starter；目标与包路径来自[应用上下文](../tooling/src/application/context.mjs)。

| 文件 | 职责 |
| --- | --- |
| [generation.test.mjs](generation.test.mjs) | operation/参数派生、公共与管理隔离、输入解码和生成声明 |
| [cli-runtime.test.mjs](cli-runtime.test.mjs) | 原生 runtime 配置优先级、拒绝顺序、离线帮助、执行和 profile 持久化 |
| [consumer-environment.mjs](consumer-environment.mjs)、[consumer-environment.test.mjs](consumer-environment.test.mjs) | 发行消费者清除仓库选择与 resolver，保留无关 preload/选项；原生子进程验证边界 |
| [consumer.test.mjs](consumer.test.mjs) | SDK 请求、CLI 凭据/登录、独立执行和表面构建隔离 |
| [release.test.mjs](release.test.mjs) | 改名配置、暂存替换失败恢复、tarball 离线安装和外部类型消费者 |

测试消费所选应用 `clients/` 的生成包、[共享 CLI runtime](../cli-runtime/README.md)和[原生生成器](../tooling/src/codegen/generate-api-clients.mjs)。构建/打包输出属于该应用 `.build/clients`，临时改名发布使用独立消费应用 fixture；不写其他产品输出。

仓库内生成器显式接收 `applicationEnvironment` 与实际应用 context；发行 CLI、npm 和独立声明编译器清除三项应用选择变量及 launcher 自身的精确 resolver preload，保留其他环境、Node 选项与 preload。清理不能只删除 CLI 凭据前缀后留下仍要求应用选择的 resolver。改名 fixture 同样从真实临时 manifest 获取 context，不依赖 cwd 后缀判断。

npm 按有效 `umask` 设置安装后 bin 权限，不能要求 owner/group/other 三组均有 execute bit。发行测试使用原生 `access(X_OK)` 并直接执行实际安装入口核对版本；原有独立复制运行、离线安装、无额外依赖、品牌、HTTP 和外部声明检查仍保留，不通过 chmod 修正测试结果。

原生 CLI runtime 的直接回归也由同一 Node 门控执行。执行时需先生成并构建所选 API clients，沿用统一监督顺序；支持与产物见[客户端工具链](../../docs/api/client-toolchain.md)，实际 Worker 消费见[跨域场景](../../tests/consumers/README.md)。
