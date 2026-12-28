# Sitemap 工作区入口

展示核心政策得出的预期条目，并提供显式实际 XML 观测。

[screen.tsx](<screen.tsx>) 从同一目录 basis 选择 includeInSitemap 条目，传递有界预期和 sitemap URL；XML 读取由 [工作区组件](<_components/sitemap-workspace.tsx>) 的检查入口发起。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权目录读取、预期条目投影和工作区组合 |
| [_components/](<_components/README.md>) | 预期列表与主动 XML 检查 |

输出政策见 [SEO 核心](<../../../../../../docs/seo/core.md>)；实际 XML 观测范围见 [检查设计](<../../../../../../docs/seo/checks.md>)。
