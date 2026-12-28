# SEO 任务布局

把外部资源上下文与当前 SEO 任务内容分开排列。

SEO 的概览、目录、详情、检查和 sitemap 页面在 AdminPage 内使用 SeoWorkspaceLayout；resources 内容槽由 ExternalResourceShortcuts 填充，数据与任务操作在调用方。

| 路径 | 职责 |
| --- | --- |
| [seo-workspace-layout.tsx](<seo-workspace-layout.tsx>) | resources 与 children 内容区的统一排列 |

任务内容见 [SEO 组件](<../_components/README.md>)；全局标题和空间见 [后台布局](<../../_layouts/README.md>)。
