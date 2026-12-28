# SEO 规则检查入口

针对当前授权目录 basis 生成纯规则检查报告。

[screen.tsx](<screen.tsx>) 经页面服务和检查服务准备输入，再调用 evaluateSeoRules；显示复用 SeoCheckReportView。实际 HTTP 检查由页面目录选择入口显式触发。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员准入、目录 basis、规则评估和报告组合 |

检查类型和边界见 [检查设计](<../../../../../../docs/seo/checks.md>)；显式目标选择见 [页面目录](<../pages/README.md>)。
