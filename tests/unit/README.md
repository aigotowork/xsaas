# 多应用组合回归

由根 unit 配置发现，验证所选应用与共享包之间的真实源码契约。

| 文件 | 职责 |
| --- | --- |
| [application-composition.test.mjs](application-composition.test.mjs) | 缺失/非法/越界目标拒绝、原生子进程解析及输出/缓存隔离 |
| [browser-composition.test.mjs](browser-composition.test.mjs) | 实际 client/admin 的独立与宿主双入口一致，以及传递浏览器闭包 |
| [browser-graph.mjs](browser-graph.mjs) | 遍历原生 workspace 值导入、重导出和 literal lazy import，擦除纯类型，缺失生成输入直接失败 |
| [migration-history.test.mjs](migration-history.test.mjs) | 原有 SQL/snapshot 的 Git blob 身份保持，历史不被重新生成 |

应用发现复用[原生上下文](../../packages/tooling/src/application/context.mjs)，执行能力分类复用[lint 规则](../../tools/lint/oxlint/architecture/workspace-policy.mjs)。这些检查覆盖 workspace 源码边，不声称解析第三方包的完整运行时闭包；真实浏览器和 Worker 行为仍需对应门控。

生成所选应用的 browser/i18n 输入后再由[监督入口](../../scripts/checks/README.md)调度；不能用 placeholder 或空发现绕过实际 app 图。
