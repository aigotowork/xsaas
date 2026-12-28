# CMS 作者变化与缓存

识别文章展示所依赖的作者字段变化，并使受影响文章和作者列表页失效。由[作者应用服务](../../../composition/cms/authors.ts)构造，消费注入的 CMS 引用读取与缓存能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出作者服务工厂和字段类型 |
| [cms-author-fields.ts](cms-author-fields.ts) | 声明展示字段及变化判断 |
| [cms-author-cache-invalidation.ts](cms-author-cache-invalidation.ts) | 收集受影响条目，并保留旧作者路径的清理目标 |
| [cms-author-fields.test.ts](cms-author-fields.test.ts) | 作者展示字段变化的回归用例 |

修改失效协作看 [cache](../cache/README.md)，理解公开作者页面与发布关系看 [CMS SEO](../../../../../../docs/seo/cms.md)。
