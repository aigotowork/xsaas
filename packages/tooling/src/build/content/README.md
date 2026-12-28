# 文件内容构建工具

根 Vite 配置与集成测试配置调用 `contentFiles`，把选中的 Markdown/MDX 来源编译成 Worker 可消费的虚拟模块；Worker 运行时不扫描文件系统。

| 文件 | 职责 |
| --- | --- |
| [plugin.ts](plugin.ts) | Vite 虚拟模块、内容构建和变更监听接入 |
| [build.ts](build.ts) | 顺序协调来源读取与 registry 校验、文档编译与跨文件链接检查、发布清单和路由能力输出 |
| [paths.ts](paths.ts) | 发现文章、隔离根路径、slug/图片约束及 README 保留名 |
| [frontmatter.ts](frontmatter.ts) | YAML/frontmatter 解析与 schema 诊断 |
| [analyze.ts](analyze.ts) | MDX 分析/编译、标题、Markdown 投影与代码高亮 |
| [imports.ts](imports.ts) | 与实际编译器及生成模块 fixture 共用 JSX runtime 选择，独立保留作者显式 imports |
| [build.test.ts](build.test.ts) | 来源组合、构建失败与实际内容产物回归 |

运行时契约由[统一内容层](../../../../saas-server/src/modules/content/README.md)拥有，作者入口在 [content](../../../../../apps/starter/content/README.md)。写作/发布规则见[文件内容指南](../../../../../docs/seo/file-authoring.md)。

Blog fixture 在原生 JSX runtime URL 改写之后校验实际写入的 ESM，不只检查编译器早期输出。此 fixture 的空作者 import 选择不改变产品的 `allowedImports`、组件或表达式能力；相对作者 import 继续以原文档为基址。模块语法校验也不证明所选依赖的传递闭包或任意表达式的运行行为。
