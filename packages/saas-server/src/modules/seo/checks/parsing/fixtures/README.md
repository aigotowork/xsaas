# SEO 解析样本

为父级 HTML、robots 与 sitemap 解析测试保留固定输入，覆盖实际响应语法和易误判内容。

| 文件 | 职责 |
| --- | --- |
| [final-response.html](final-response.html) | 真正节点、脚本伪标签、隐藏文本、后置 metadata 和 JSON-LD 样本 |
| [robots.txt](robots.txt) | 通用 / 指定 UA、重复分组与 Allow / Disallow 匹配样本 |
| [sitemap.xml](sitemap.xml) | XML 命名空间、实体、CDATA、语言 alternate 与重复 URL 样本 |

消费者与解析限制见[父级解析入口](../README.md)，修改样本时同时核对 [HTML](../html.test.ts)、[robots](../robots.test.ts)或 [sitemap](../sitemap.test.ts)的预期。
