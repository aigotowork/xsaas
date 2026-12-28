# 工程治理检查器

## 模块说明

提供规则文档一致性和目录结构治理。命令入口由 `scripts/checks/governance/` 编排；规则设计见[工程治理](../../../docs/engineering-governance/README.md)和[目录治理](../../../docs/engineering-governance/structure.md)。

## 依赖关系

依赖 Node 标准库、已有 JSONC/Markdown parser 与项目 TypeScript AST API；由根 lint、独立治理命令和 Vitest 使用。这里不依赖业务运行时或 Cloudflare 绑定。

## 目录与文件

| 文件 | 职责 |
| --- | --- |
| [rule-documentation.mjs](rule-documentation.mjs) | 发现已启用规则并验证唯一说明与必需字段 |
| [rule-documentation.test.ts](rule-documentation.test.ts) | 文档发现、误报和缺项拒绝样例 |
| [diagnostics.mjs](diagnostics.mjs) | 透传原生 lint 输出与退出状态，补充原则、修复建议和文档入口 |
| [diagnostics.test.ts](diagnostics.test.ts) | 诊断流、退出状态和规则指引路由的回归 |
| [structure.mjs](structure.mjs) | 目录指标、README 预算/链接/归属与渐进门控 |
| [structure.test.ts](structure.test.ts) | 纯规则和真实临时 Git CLI 正反例 |

诊断包装只从原生诊断代码与 formatter/JSON 分隔符识别规则；Oxlint `Rule timings` 表中带数值列的规则名属于性能统计，不产生修复指引。stdout/stderr 原样透传，解析只保留每个流末尾 256 字符以连接跨 chunk 代码，并在流结束时处理没有换行的最后一条诊断；ANSI 样式只在解析副本中移除。回归保留 native/JSON、跨 chunk、零退出码真实告警、性能表零告警以及失败状态的正反例。
