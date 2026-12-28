# CMS 缓存失效

把条目、标签、导航和作者变化转成数据标签、页面与边缘缓存的清理目标，并记录持久化提交后的效果。由[应用缓存装配](../../../composition/cms/cache.ts)注入存储、页面清理、预热和延迟重清能力，CMS 写入服务消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[server.ts](server.ts) | 分别暴露纯标签入口和服务端工厂 |
| [cms-cache-invalidation.ts](cms-cache-invalidation.ts) | 编排标签失效、导航 memo 清理、页面清理及后续效果 |
| [cms-invalidation-scopes.ts](cms-invalidation-scopes.ts) | 判定状态、条目和导航变化对应的影响范围；兼容导出词汇，纯队列协议直接消费 [model/cache.ts](../model/cache.ts) |
| [cms-entry-page-purge.ts](cms-entry-page-purge.ts) | 选择并清理 HTML 与 Markdown 页面目标 |
| [cms-navigation-entry-paths.ts](cms-navigation-entry-paths.ts)、[cms-navigation-page-purge.ts](cms-navigation-page-purge.ts) | 导航路径读取和内置 Docs 清理路径 |
| [cms-section-cache-tags.ts](cms-section-cache-tags.ts) | 按博客、Docs 和 Markdown 页面共享标签 |
| [cms-mutation-report.ts](cms-mutation-report.ts)、[cms-cache-purge-report.ts](cms-cache-purge-report.ts) | 效果类型及调用范围内的提交、失败报告 |
| [失效测试](cms-cache-invalidation.test.ts)、[页面测试](cms-entry-page-purge.test.ts)、[报告测试](cms-cache-purge-report.test.ts)等 `*.test.ts` | 验证范围、执行顺序、标签写入和 Markdown 清理 |

修改能力边界看 [CMS contracts](../contracts.ts)；理解跨层缓存与发布后效果看[边缘缓存](../../../../../../docs/runtime/edge-caching.md)和 [CMS SEO](../../../../../../docs/seo/cms.md)。
