# Sitemap 预期与 XML 观测

把当前目录的 sitemap 预期与主动检查的实际 XML 证据并列呈现。

[sitemap 页面](<../screen.tsx>) 提供 basis、完整性、总量、有界条目与 URL；组件复用 SeoCheckPanel，不在渲染时自动发起 XML 检查。

| 路径 | 职责 |
| --- | --- |
| [sitemap-workspace.tsx](<sitemap-workspace.tsx>) | 预期条目表、截断说明、XML 链接与显式检查 |
| [sitemap-workspace.stories.tsx](<sitemap-workspace.stories.tsx>) | 用有界 Action 替身呈现主动 XML 观测与不完整预期；不访问外部站点 |

检查协调见 [SeoCheckPanel](<../../_components/seo-check-panel.tsx>)；报告协议见 [SEO 检查协议](<../../../../../../saas-server/src/modules/seo/checks/protocol/index.ts>)。
