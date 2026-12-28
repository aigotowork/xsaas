# 博客文章与数字分页

承接 `/blog/[slug]`：普通 slug 渲染文章，合法数字参数复用博客列表。

页面调用 Blog reader 读取内容或列表，使用统一 ContentBody、标签、作者与目录导航；SEO 来自内容事实，非规范数字页会重定向。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 文章/数字分页分流、正文与元数据 |
| [not-found.tsx](<not-found.tsx>) | 文章不存在时的恢复入口 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 由博客与 SEO reader 生成分享图片 |

列表装配见[博客组件](<../_components/README.md>)；路径归一规则见[博客路由](<../../../../../../../../../packages/saas-server/src/modules/content/blog-routing.ts>)。
