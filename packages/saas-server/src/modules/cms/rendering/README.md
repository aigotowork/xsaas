# CMS 正文产物

把编辑器 JSON 转成 HTML、Markdown、摘要和目录，供内容网关、应用缓存读取及公开页面消费；输入来自调用方，不在此获取数据库。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[table-of-contents-tree.ts](table-of-contents-tree.ts) | 可共享的目录树工具与类型 |
| [render-cms-html.ts](render-cms-html.ts)、[cms-image-extension.ts](cms-image-extension.ts) | 服务端 HTML 渲染和图片节点规则 |
| [cms-entry-artifacts.ts](cms-entry-artifacts.ts)、[cms-renderer-build-id.ts](cms-renderer-build-id.ts) | HTML / 目录产物及渲染构建身份 |
| [extract-table-of-contents.ts](extract-table-of-contents.ts)、[extract-text-from-content.ts](extract-text-from-content.ts) | 提取标题、纯文本和描述 |
| [render-content-to-markdown.ts](render-content-to-markdown.ts) | JSON 内容到 Markdown 的投影 |
| [build-cms-entry-markdown-response.ts](build-cms-entry-markdown-response.ts) | 条目 Markdown 文档及响应构造 |
| [HTML 测试](render-cms-html.test.ts)、[Markdown 测试](render-content-to-markdown.test.ts)、[响应测试](build-cms-entry-markdown-response.test.ts) | 转义、节点输出与机器阅读响应回归 |

来源统一后的页面渲染见 [Content rendering](../../content/rendering/README.md)，Markdown 页面协议见 [markdown-pages](../../content/representations/README.md)。
