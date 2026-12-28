# 西班牙文文件产品指南

保存 Docs 集合的 `es` 语言文章，由[文件内容编译器](../../../../../packages/tooling/src/build/content/README.md)读取并生成站点内容产物。

| 文件 | 职责 |
| --- | --- |
| [example.mdx](example.mdx) | 草稿指南：来源挂载、发布状态、Callout 与代码示例 |

此示例与相邻语言共享 `id: example`，各语言分别发布。实际来源和路径由[集合入口](../README.md)所链接的配置选择；此 README 仅供维护导航。

新增或翻译文章前读[文件写作指南](../../../../../docs/seo/file-authoring.md)，精确字段由[frontmatter schema](../../../../../packages/saas-server/src/modules/content/schemas/frontmatter.ts)拥有。
