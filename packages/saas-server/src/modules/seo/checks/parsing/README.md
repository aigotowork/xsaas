# SEO 响应证据解析

把完整响应正文转成有界 SEO 证据，供父级响应比较流程消费；不执行页面脚本。解析失败与截断保留为状态，调用方不能据此断言标签不存在。

| 路径 | 职责 |
| --- | --- |
| [html.ts](html.ts) | 借助 unified / rehype 读取真实节点；meta 声明和 link 关系分别提取，沿用同一字段预算、head 位置与原始证据 |
| [robots.ts](robots.ts) | 借助 robots-parser 判断指定 UA 与页面 URL 的权限 |
| [sitemap.ts](sitemap.ts) | 借助 saxes 解析命名空间 XML，限制大小 / 深度并保留错误 |
| [html.test.ts](html.test.ts)、[robots.test.ts](robots.test.ts)、[sitemap.test.ts](sitemap.test.ts) | 真实节点、robots 优先级及 XML 完整性 / 预算回归 |
| [fixtures/](fixtures/README.md) | 解析用 HTML、robots 和 XML 样本 |

证据与报告的关系见 [checks](../README.md)和[检查设计](../../../../../../../docs/seo/checks.md)。
