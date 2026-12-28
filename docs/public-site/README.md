---
schema: document
description: 公共站点设计与页面内容文档入口
links: [./design.md, ./pages-and-blocks-audit.md]
---

# 公共站点

公共站点为访客提供产品说明、真实价格/权益、联系、安全和更新入口，并为开发者与 Agent 提供同源 API 发现。页面组合现有 Catalog、反馈、内容、OpenAPI 和 SEO 能力；不得从模板素材推造业务承诺。

| 文档 | 适用问题 |
| --- | --- |
| [站点设计](design.md) | 页面职责、模块关系、内容规则、发现与运行边界 |
| [页面与区块盘点](pages-and-blocks-audit.md) | 检查页面、机器端点和可组合区块的覆盖及候选缺口 |
| [博客编辑与选题](blog-strategy.md) | 技术博客主线、中文选题地图、首批深度 brief 与 Agent 创作方法入口 |
| [表达素材与内容组合（研究）](../../.agent-guides/local/domains/technical-blog/sketches/materials-and-composition.md) | 博客、功能演示及关联宣发的素材选择、实录与制作短片、组合和渠道版本；不代表当前渲染支持 |

新增页面时同时检查 locale 路由、静态公开路由声明、发现索引和所属内容来源；修改 SEO、CMS 或 API 事实时进入其领域文档。实际交付与浏览器证据见[整合任务](../../.controller/public-site/tasks/integration.md)。

## 基座完整性复审（2026-11-01）

旧链接锚点保留；完整复审与建议见[站点设计](design.md#基座完整性复审2026-11-01)。候选验收结果仍以[整合任务](../../.controller/public-site/tasks/integration.md)为准。

组件预览从各拥有者进入：[公开区块](../../apps/starter/host/src/app/[locale]/(marketing)/_components/README.md)、[Blog 展示](../../apps/starter/host/src/app/[locale]/(marketing)/blog/_components/README.md)、[Docs 阅读](../../apps/starter/host/src/app/[locale]/(marketing)/docs/_components/README.md)、[API 参考](../../apps/starter/host/src/app/[locale]/(marketing)/docs/api/_components/README.md)和[共享导航](../../apps/starter/host/src/app/[locale]/_components/site-navigation/README.md)。它们使用生产组件和受控外部效果；实际运行结果归当前 warning-remediation Task，不以静态关联宣称完成浏览器验收。
