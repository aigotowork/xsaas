# 统一内容服务注入测试

验证 `ContentService` 的来源隔离、授权、状态投影和依赖注入。测试用局部 CMS、文件与 SEO 能力替身构造服务，不依赖应用默认实例。

| 文件 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 内容服务、可选页面事实贡献、作用域隔离与授权先于来源读取的行为回归 |
| [fixtures.ts](fixtures.ts) | 文件配置、清单、CMS 网关、内容 / SEO 依赖及编译内容装配辅助 |

被测能力见 [Content](../README.md)与[契约](../contracts.ts)；Blog、Docs 的专属用例分别留在 [blog](../blog/README.md)和 [docs](../docs/README.md)。
