# 联系页

在 `/contact` 展示反馈入口、可配置邮箱和有效报告指引。

页面消费 publicSiteConfig 的联系邮箱；未配置邮箱时呈现反馈渠道，并复用公共布局和资源区块。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 联系渠道、邮箱降级和报告步骤 |

邮箱来源见[公共站点配置](<../../../../../../config/public-site.ts>)；提交入口见[反馈页](<../feedback/README.md>)。
