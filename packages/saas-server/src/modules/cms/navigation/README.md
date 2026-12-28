# CMS 导航树与路径

拥有导航树组装、保存、路径解析和 Docs 页面定位。CMS 管理工作区与统一 [Docs reader](../../content/docs/README.md)消费；[应用读取装配](../../../composition/cms/reads/navigation.ts)负责缓存和实际存储依赖。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 纯工具入口及导航读写 / 存储能力 |
| [service.ts](service.ts) | 校验并保存导航树，协调图标、重定向和缓存 |
| [cms-navigation-tree.ts](cms-navigation-tree.ts)、[cms-navigation-tree-query.ts](cms-navigation-tree-query.ts) | 树组装、语言裁剪与新鲜读取 |
| [cms-paths.ts](cms-paths.ts)、[selectors.ts](selectors.ts) | 路径规范化、祖先与前后项选择 |
| [resolve-docs-page.ts](resolve-docs-page.ts) | 根据注入的树和条目读取解析 Docs 页面及语言回退 |
| [cms-navigation-config.ts](cms-navigation-config.ts)、[docs-config.ts](docs-config.ts) | 导航配置选择与 Docs 路由值 |
| [navigation-memos.ts](navigation-memos.ts) | 导航内存 / 请求 memo 及统一清理 |
| [public-navigation-links.ts](public-navigation-links.ts) | 依据来源配置投影公开导航链接 |
| [树测试](cms-navigation-tree.test.ts)、[仓储测试](repository.test.ts)、[定位测试](resolve-docs-page.test.ts)等 `*.test.ts` | 树、保存、memo、语言回退和公开链接回归 |

理解管理端与公开路径关系看 [CMS 指南](../../../../../../docs/admin-console/cms.md)；写入后的失效目标见 [cache](../cache/README.md)。

`CmsNavigationAdminReader.getFreshCmsNavigationWithEntries` 返回 `{tree, entries}`：树与编辑选项共用一次新鲜的默认语言集合读取，包含原生 tag 关系。公开缓存树、保存后的新鲜树和管理视图复用同一个路径、图标与 live-pruning 构造器；管理调用者不能再单独列一次集合来组装同一屏幕。
