# 内容文档页面

承接 `/docs` 与内容路径，渲染文档根、分组、正文及声明的重定向。

页面使用请求内 cache 复用 Docs reader 的 resolveRoute 结果，组合正文、面包屑、前后篇、目录和 Markdown 操作；读取失败与不存在分别处理。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 路线解析、内容渲染、SEO、分组卡片及导航 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 按文档路径生成分享图片 |

来源和路线语义见[内容服务](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)；页面展示见[Docs 组件](<../_components/README.md>)。
