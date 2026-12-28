# Markdown 页面缓存清理入口

向[应用 Markdown 装配](../../../../composition/content/markdown.ts)导出显式 KV 清理能力；CMS 发布后的清理调用使用该能力。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `createMarkdownPageCache` 和 `MarkdownPageCache` 类型 |

实现见 [purge-page-cache.ts](../purge-page-cache.ts)：按当前构建、语言和路径前缀有界扫描 / 删除，保留提交后的失败处理。页面表示流程见[父目录](../README.md)，失效调用方见 [CMS cache](../../../cms/cache/README.md)。
