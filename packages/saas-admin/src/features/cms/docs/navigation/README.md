# 旧文档导航兼容路由

将旧的文档导航 URL 转到 `/admin/cms/navigation/docs`，保留可支持的编辑上下文。

本页先验证管理员，再通过本地化 redirect 传递 entryId、node 和 panel；导航树读取及编辑由目标路由负责。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 构造保留上下文的目标 URL 并重定向。 |

目标页面见 [配置导航工作台](<../../navigation/[siteKey]/README.md>)。
