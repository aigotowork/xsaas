# CMS 输入校验

集中保存 CMS 操作复用的 Zod 输入校验，限制与消息沿用项目 validation 约定。领域入口见[CMS](../README.md)。

依赖[共享字段](../../../contracts/schemas/fields.ts)、[validation](../../../contracts/validation.ts) 与 browser-safe CMS 模型；表单和[CMS browser 契约](../../../contracts/browser/cms.ts)复用同一输入，媒体服务契约复用媒体 schema 的推导类型。每份声明对应不同操作对象，保持独立入口；翻译目标字段由 entry/tag 共用，避免重复其语言规则。

| 文件 | 职责 |
| --- | --- |
| [entry.schema.ts](entry.schema.ts) | 条目字段、发布时序、编辑工作区和条目翻译输入 |
| [icons.schema.ts](icons.schema.ts) | 有界图标搜索与自定义 SVG 预览输入 |
| [media.schema.ts](media.schema.ts) | 媒体分页/选择器、R2 key、图片上传和属性编辑输入 |
| [navigation.schema.ts](navigation.schema.ts) | 导航树、图标引用和导航标题翻译输入 |
| [tag.schema.ts](tag.schema.ts) | 标签新增、编辑、标识与翻译输入 |
| [translation.schema.ts](translation.schema.ts) | 条目与标签共用的源语言、目标语言及自动翻译字段 |
| [version.schema.ts](version.schema.ts) | 版本列表与条目/版本引用输入 |

校验只处理输入表达；内容持久化、发布效果与媒体生命周期由 CMS 服务处理。新增操作保持原生契约注册链，见[共享操作迁移](../../../../../../docs/development/contract-driven-migration.md)。
