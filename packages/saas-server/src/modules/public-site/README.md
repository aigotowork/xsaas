# 公开站点数据与发现文档

提供匿名定价展示、博客 RSS、安全联系文档、密码管理器发现路径和公开 Skill 分发。定价由[应用装配](../../composition/content/public-site.ts)注入商业目录与就绪读取，RSS 使用统一内容能力；公开页面和机器路由通过公共入口消费这些能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 公开入口与定价读取能力 / 依赖 |
| [pricing.ts](pricing.ts) | 商品销售投影、语言说明、权益展示与可购买判断 |
| [discovery.ts](discovery.ts) | 从显式输入构造有效期内的 security.txt，并复用共享 locale 解析生成密码管理器发现路径 |
| [skills.ts](skills.ts) | 明确发布的 Skill 内容、名称 / 版本查找与下载 URL |
| [updates.ts](updates.ts) | 博客 RSS 输出、语言 feed 路径和输出边界 |
| [pricing.test.ts](pricing.test.ts)、[discovery.test.ts](discovery.test.ts) | 定价依赖隔离、禁用购买与发现文档输入回归 |

页面组合见[公共站点指南](../../../../../docs/public-site/README.md)，商业规则见 [Billing](../billing/README.md)，文章来源见 [Content](../content/README.md)。
