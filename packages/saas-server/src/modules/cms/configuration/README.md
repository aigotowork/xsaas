# CMS 配置解释与字段描述

解释项目集合声明，为后台生成字段描述、状态展示配置和本地化标签。集合数据由[项目配置](../../../../../../apps/starter/config/cms-collections.ts)拥有，后台表单、状态组件与应用守卫消费这里的入口。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出集合识别、能力守卫和标签本地化入口 |
| [cms-models.ts](cms-models.ts) | 集合、导航站点和 CMS 配置声明类型 |
| [collections.ts](collections.ts) | 从已声明集合校验并解析 slug |
| [zod-to-field-config.ts](zod-to-field-config.ts) | 将 Zod 字段转为表单字段描述 |
| [cms-entry-status-config.ts](cms-entry-status-config.ts) | 条目状态的展示描述与查找 |
| [localized-label.ts](localized-label.ts) | 将已知模板标签映射到翻译入口，保留自定义标签 |
| [字段测试](zod-to-field-config.test.ts)、[标签测试](localized-label.test.ts) | 字段转换与标签回退用例 |

调整集合字段或导航声明看 [CMS 指南](../../../../../../docs/admin-console/cms.md)；纯状态值由 [model](../model/README.md)拥有。
