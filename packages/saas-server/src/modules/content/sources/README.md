# 内容来源投影与清单

把构建产物、CMS 网关和代码路由投影成统一内容摘要与 SEO 页面事实，由父模块的内容服务和目录收集器消费。CMS I/O 通过注入的 `ContentCmsGateway` 提供，文件来源使用构建清单与文本能力。

| 文件 | 职责 |
| --- | --- |
| [inventory.ts](inventory.ts) | 按集合收集来源清单、诊断和读取状态 |
| [budget.ts](budget.ts) | 共享候选、字节和截止时间预算判断 |
| [cms.ts](cms.ts)、[cms-tags.ts](cms-tags.ts) | CMS 分页扫描、导航 / 标签基础与公开投影 |
| [mdx.ts](mdx.ts)、[mdx-read.ts](mdx-read.ts) | 文件摘要、别名事实与按需正文读取 |
| [code.ts](code.ts) | 代码路由的页面事实和语言分组；API 操作以有界摘要生成 SEO metadata，完整描述保留在参考正文 |
| [budget.test.ts](budget.test.ts)、[configuration.test.ts](configuration.test.ts)、[llms.test.ts](llms.test.ts)、[code.test.ts](code.test.ts) | 预算、来源配置、代码事实契约和完整目录发现输出回归 |

边界类型看 [ports.ts](../ports.ts)，来源配置看[项目 content-sources](../../../../../../apps/starter/config/content-sources.ts)；CMS 网关见 [CMS content](../../cms/content/README.md)，文件发布见[内容指南](../../../../../../apps/starter/content/README.md)。
