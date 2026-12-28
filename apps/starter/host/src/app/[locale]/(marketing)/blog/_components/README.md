# 博客列表与展示

为博客首页、数字分页、作者及标签页面提供列表与公共展示。

BlogListPage 调用 Blog reader 读取列表与元数据；卡片和标签组件消费统一 ContentSummary/ContentTag，分页通过本地化导航生成链接。

| 路径 | 职责 |
| --- | --- |
| [blog-list-page.tsx](<blog-list-page.tsx>) | 列表数据、元数据、空态与 JSON-LD 装配 |
| [blog-card.tsx](<blog-card.tsx>) | 文章摘要、日期、作者和标签卡片 |
| [blog-pagination-server.tsx](<blog-pagination-server.tsx>) | 服务器端上一页/下一页导航 |
| [blog-back-link.tsx](<blog-back-link.tsx>) | 返回上级集合的链接 |
| [blog-empty-state.tsx](<blog-empty-state.tsx>) | 空列表展示 |
| [cms-entry-tags.tsx](<cms-entry-tags.tsx>) | 文章标签链接与展示数量裁剪 |
| [cms-entry-tags-overflow.tsx](<cms-entry-tags-overflow.tsx>) | 被裁剪标签的数量提示 |

路由消费者从[博客入口](<../README.md>)进入；统一内容类型见[内容服务](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)。

[阅读场景](blog.stories.tsx)直接渲染卡片、列表视图、空态、标签和分页，覆盖可选元数据、长摘要、标签裁剪与首/中/末页。`BlogListPage` 保留一次请求读取、not-found 与 JSON-LD 装配；[BlogListView](blog-list-view.tsx)拥有相同的公开展示，消费 reader 的摘要与已解析消息，不构造来源或改变可见性。场景不证明真实 CMS 读取或路由跳转。

首/末页不可用的上一页/下一页保留链接语义并声明 `aria-disabled`，没有 href 或键盘停靠点；文字使用 `muted-foreground`，避免整项透明度降低可读性。边界场景同时断言不可用状态及相邻可用页的本地化目标。
