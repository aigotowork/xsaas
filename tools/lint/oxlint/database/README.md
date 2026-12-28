# D1 写入约束规则

由项目 Oxlint 插件注册，沿项目数据库 client 的局部来源识别交互式事务调用，提示使用 D1 支持的 batch。

| 文件 | 职责 |
| --- | --- |
| [no-d1-transactions.js](no-d1-transactions.js) | D1 client 来源和 `.transaction` 的 AST 诊断 |
| [no-d1-transactions.test.ts](no-d1-transactions.test.ts) | 项目 D1、别名及非 D1 调用的规则样例 |

精确注册和启用方式见[插件入口](../README.md)与根 `.oxlintrc.json`。数据库写入与迁移规则见[数据指南](../../../../docs/data/README.md)，规则实现不模拟数据库运行行为。
