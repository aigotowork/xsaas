# 作者列表分页入口

承接 `/blog/authors/[authorId]/[page]`，沿用作者列表的全部读取与展示。

App Router 将 page 参数传给父页面实现；页码校验、规范路径、元数据和列表由上级 page.tsx 统一处理。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 重新导出父页 default 与 generateMetadata |

修改分页行为读[作者列表](<../README.md>)；URL 构造见[博客路由规则](<../../../../../../../../../../../packages/saas-server/src/modules/content/blog-routing.ts>)。
