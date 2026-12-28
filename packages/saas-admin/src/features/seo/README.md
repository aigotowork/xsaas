# SEO 管理工作区

围绕统一页面事实提供概览、目录、候选详情、规则检查和 sitemap 观测。

页面经 [SEO application 装配](<../../../../saas-server/src/composition/seo/README.md>) 获取授权目录和检查能力；核心服务拥有事实与索引政策，浏览器仅协调筛选和显式检查。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 目录 basis、总量与摘要的概览入口 |
| [layout.tsx](<../../app.tsx>) | SEO 工作区客户端消息范围 |
| [loading.tsx](<../../runtime/route-data.tsx>) | 来源读取期间的页面骨架 |
| [error.tsx](<../../runtime/route-data.tsx>) | 来源失败提示与显式重试 |
| [_components/](<_components/README.md>) | 目录、详情、规则和观测结果组件 |
| [_layouts/](<_layouts/README.md>) | 资源上下文与当前任务区域 |
| [checks/](<checks/README.md>) | 当前目录 basis 的纯规则报告 |
| [pages/](<pages/README.md>) | 页面目录筛选、路径分组和详情入口 |
| [sitemap/](<sitemap/README.md>) | 核心预期与显式 XML 观测 |
| `_actions/` | 空的结构占位；检查组件当前消费生成的 content Actions |

事实、政策和后台职责见 [SEO 领域入口](<../../../../../docs/seo/README.md>)；界面设计见 [SEO 管理工作台](<../../../../../docs/seo/admin.md>)。
