# 统一 Docs 阅读与搜索

在代码参考页、文件文章与 CMS 导航之间组织 Docs 阅读、导航、语言回退、重定向和搜索。由[内容应用装配](../../../composition/content/index.ts)提供内容与来源能力，公开 Docs 页面和内容搜索 API 消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | DocsReader、导航、搜索和路由结果能力 |
| [service.ts](service.ts) | 根页 / 文章读取、共享读取基础与路由结果 |
| [navigation.ts](navigation.ts) | 文件导航、深度优先展开和前后项选择 |
| [cms-navigation.ts](cms-navigation.ts) | 从共享 CMS 基础投影公开导航与图标 |
| [search.ts](search.ts) | 合并代码路由、文件文本和 CMS 搜索结果 |
| [导航测试](navigation.test.ts)、[搜索测试](search.test.ts)、[CMS 测试](cms.test.ts)、[服务测试](service.test.ts)、[来源测试](provider.test.ts) | 导航、语言、来源故障与路由回归 |

修改来源分区看 [sources](../sources/README.md)，CMS 树规则见 [CMS navigation](../../cms/navigation/README.md)；文件文章的发布约束见[文件编写指南](../../../../../../docs/seo/file-authoring.md)。
