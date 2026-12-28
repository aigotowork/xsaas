# CMS 内容读取网关

向统一 [Content](../../content/README.md) 提供 CMS 的轻量清单、公开正文、Docs 重定向和搜索能力。由[应用内容装配](../../../composition/cms/content.ts)注入存储、条目读取、导航与搜索能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 对外导出网关工厂与契约 |
| [contracts.ts](contracts.ts) | 清单记录、稳定 ID 分页存储和读取能力 |
| [service.ts](service.ts) | 校验公开正文身份与状态，按需生成 HTML / Markdown，并委派重定向和搜索 |

改变网关先读原生契约；来源预算、分区和公开投影由 [Content sources](../../content/sources/README.md)负责，正文产物由 [rendering](../rendering/README.md)生成。
