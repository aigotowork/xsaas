# CMS 标签管理

提供标签列表、新建、编辑及共享 slug 语言组的管理入口。

页面用应用 CMS tags 服务读取标签、翻译覆盖和引用条目；客户端组件通过生成的 CMS Actions 写入。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 读取规范标签与组级翻译覆盖，组合列表和创建入口。 |
| [_components/](<_components/README.md>) | 标签表格、RHF 表单和翻译切换。 |
| [[id]/](<[id]/README.md>) | 单个标签的编辑、语言上下文与条目引用。 |
| [new/](<new/README.md>) | 新标签的服务端页面上下文。 |

标签能力与领域归属见 [CMS 服务](<../../../../../saas-server/src/modules/cms/README.md>)；输入声明见 [标签 schema](<../../../../../saas-server/src/modules/cms/schemas/tag.schema.ts>)。
