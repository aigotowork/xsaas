# SEO 纯决策

根据页面事实、真实语言组与站点上下文决定 canonical、robots、语言 alternate、社交信息和 sitemap 资格。页面服务、输出与检查复用同一规则，函数不获取数据库或请求身份。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出目录解析和原因 / 问题代码 |
| [contracts.ts](contracts.ts) | SEO 上下文、原因、问题和决策结果 |
| [resolve.ts](resolve.ts) | 单页与目录决策、语言 / canonical / 日期及索引规则 |
| [resolve.test.ts](resolve.test.ts) | 发布、环境、冲突、语言回退和输出资格回归 |

事实契约见 [pages](../pages/README.md)，框架字段映射见 [output](../output/README.md)；长期规则与限制见[SEO 核心设计](../../../../../../docs/seo/core.md)。
