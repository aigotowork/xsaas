# 外部资源目录

展示根据当前部署配置解析出的外部服务资源及配置入口；Stripe 可通过当前凭据进行有时限的只读账户识别。

[screen.tsx](<screen.tsx>) 授权后调用 [平台资源解析](<../../../../saas-cloudflare/src/composition/external-resources.ts>)；客户端按 URL 关键词、供应商和分类筛选安全资源 DTO，展示复用 console 的 ExternalResourceLinks。身份、模式与动作同排，来源/缺项使用共享 AdminHelpPopover；目录每项只保留一份技术配置折叠区，域页面不显示此区。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权、资源目录读取与页面壳 |
| [layout.tsx](<../../app.tsx>) | 资源目录客户端消息范围 |
| [resources-workspace.tsx](<resources-workspace.tsx>) | URL 筛选、目录说明与配置分区跳转 |
| [resources-links.test.tsx](<resources-links.test.tsx>) | 资源链接、详情披露及配置导航回归 |
| [resources-workspace.stories.tsx](<resources-workspace.stories.tsx>) | 真实目录的筛选、空结果恢复、原生详情展开及暗色翻译场景 |
| [_layouts/](<_layouts/README.md>) | 目录说明、筛选和结果区域布局 |

资源类型与安全 DTO 见 [资源领域](<../../../../saas-server/src/modules/external-resources/README.md>)；具体链接呈现见 [控制台资源组件](<../_components/console/README.md>)。
