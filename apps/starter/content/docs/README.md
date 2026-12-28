# 文件产品文档集合

为站点 Docs 提供按语言组织的 MDX 指南。工程文档归根 `docs/`；本集合由[来源配置](../../config/content-sources.ts)选取并挂载到产品文档路由。

| 路径 | 职责 |
| --- | --- |
| [en/](en/README.md) | 英文产品指南 |
| [es/](es/README.md) | 西班牙文产品指南 |
| [zh/](zh/README.md) | 中文产品指南 |

同一指南的翻译共享内容 `id`，发布状态按语言分别维护。读取由[统一内容层](../../../../packages/saas-server/src/modules/content/README.md)承接，构建期编译与写作约束见[文件写作指南](../../../../docs/seo/file-authoring.md)。
