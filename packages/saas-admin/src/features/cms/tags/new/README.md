# CMS 新标签页面

在服务端提供新标签表单的鉴权、标题和面包屑上下文。

从标签列表创建入口进入；本页验证管理员，使用 TagForm 的 create 模式，表单通过既有 CMS Action 创建标签。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 本地化新建页面并组合共享标签表单。 |

字段和创建交互见 [标签组件](<../_components/README.md>)；约束见 [标签 schema](<../../../../../../saas-server/src/modules/cms/schemas/tag.schema.ts>)。
