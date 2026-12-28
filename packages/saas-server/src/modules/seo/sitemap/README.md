# 公开页面清理清单

向[后台系统维护装配](../../../composition/admin/system.ts)提供所有已观察公开路由的缓存清理路径。使用注入的 SEO 公开目录能力，保留 noindex、未列入 sitemap 和重定向路径。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `collectPublicPages` |
| [public-pages.ts](public-pages.ts) | 拒绝不完整目录，并从失效路径选择器归集去重路径 |
| [public-pages.test.ts](public-pages.test.ts) | 验证清理范围和不完整目录拒绝 |

页面事实与失效选择器见 [SEO pages](../pages/README.md)；搜索引擎 sitemap 产物由 [SEO output](../output/README.md)构造。
