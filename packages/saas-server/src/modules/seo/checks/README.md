# SEO 规则与响应检查

把同一页面目录依据转成规则预期，并对选定公开目标作有界 HTTP 检查。由[应用 SEO 装配](../../../composition/seo/index.ts)注入实时授权、限流、目录、传输和时钟；后台与[CLI](../../../../../tooling/src/commands/seo-check.ts)消费共享规则和报告。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts)、[ports.ts](ports.ts) | 检查能力、输入 / 报告 / 限额及所需依赖 |
| [service.ts](service.ts) | 管理员鉴权、限流与目录依据准备 |
| [input.ts](input.ts) | 公开目标选择、输入构建和报告依据比较 |
| [rules.ts](rules.ts) | 纯规则评估、报告汇总与细节裁剪 |
| [http.ts](http.ts) | 限定目标、重定向、请求 / 字节 / 时间预算和 HTTP 观察 |
| [responses.ts](responses.ts)、[comparison.ts](comparison.ts) | 组织页面、robots、sitemap 和资源观察并与预期比较 |
| [parsing/](parsing/README.md) | HTML、robots 与 sitemap 证据解析 |
| [protocol/](protocol/README.md) | schema / 客户端可用的纯协议边界 |
| [tests/](tests/README.md) | 输入、授权与有界响应执行回归 |

精确支持范围与报告含义见[检查设计](../../../../../../docs/seo/checks.md)；页面事实与完整性由 [pages](../pages/README.md)拥有。
