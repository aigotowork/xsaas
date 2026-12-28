# Catalog 生成与翻译审阅工具

为显式选择的应用提供消息生成、客户端使用分析和翻译审阅，读取应用按职责拆分的 locale catalog，输出应用本地类型、descriptor 和审阅状态。

| 文件族 | 职责 |
| --- | --- |
| [check.mjs](check.mjs) | 复用一次 catalog 读取，顺序检查生成物和翻译审阅状态 |
| [catalogs.mjs](catalogs.mjs)、`catalogs.d.mts` 与对应测试 | 读取、合并、拆分和写回 catalog 模块 |
| [generate.mjs](generate.mjs) | 校验语言结构并生成 payload-free 消息声明与 descriptor |
| [client-usage.mjs](client-usage.mjs)、`client-usage.d.mts` | 通过原生 AST 的 import/export/call 事实分析客户端消息 scope |
| [review.mjs](review.mjs)、[review-rules.mjs](review-rules.mjs) 与对应测试 | 审阅命令、状态规则与失败回归 |
| 应用 `messages/review-state.json` | 由审阅命令读写的应用本地账本；catalog 发现会排除它 |

运行时入口与消息归属见 [i18n](../../../i18n/src/README.md)，修改翻译流程前读[i18n 指南](../../../../docs/i18n/README.md)。

Disposable compiler tests extend the selected app configuration and resolve native Node types through the workspace's installed type root; temporary configuration placement must not change the tested ICU contracts. Review fixtures that remove catalogs retain `messages/review-state.json`, so repeat-baseline protection is exercised against an existing ledger rather than a deleted directory.

The usage scanner keeps one traversal with local declaration/call collectors: erased types and quoted examples add no edges, literal lazy imports do, and descriptor aliases resolve only selected `Client.` namespaces. Per-root facts caches retain edges independently of `followImports`; the source lease and lazily acquired native API keep their existing `finally` owners. [Native graph regressions](../../../i18n/src/client-usage.test.ts) cover those contracts; provider supply assertions remain in [client-namespaces.test.tsx](../../../i18n/src/client-namespaces.test.tsx).
