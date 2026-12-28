# SEO 页面目录与能力

拥有内容候选、页面事实、目录完整性、管理清单和公开目录读取。由[应用 SEO 装配](../../../composition/seo/index.ts)注入内容事实、实时管理员守卫、站点设置、描述和时钟，metadata、发现文档及管理工作台消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 目录服务、事实、身份和管理查询的公开能力 |
| [ports.ts](ports.ts) | 内容读取、授权、配置和时间依赖 |
| [service.ts](service.ts) | 按受众复用读取依据、管理授权、定位候选与单页 SEO 解析 |
| [directory.ts](directory.ts) | 目录组装、冲突 / 完整性、管理筛选 / 路径子项、单候选与失效路径选择 |
| [identity.ts](identity.ts) | 候选 / 页面键、有效路径与公开路由归属 |
| [directory.test.ts](directory.test.ts)、[service.test.ts](service.test.ts) | 目录、未知计数、身份和服务注入回归 |

来源事实见 [Content](../../content/README.md)，判断规则见 [policy](../policy/README.md)，纯身份消费从 [identity](../identity/README.md)进入；模型说明见[SEO 核心](../../../../../../docs/seo/core.md)。

`selectAdminPage({basis,candidate})` 从已经授权的目录依据中定位候选。原生 service 和管理详情装配共用该选择器，HTTP 详情不会为选择单页再次列出来源；不完整来源仍不能证明候选不存在。
