# CMS 读取装配测试

验证公开读取产物、缓存关系与变更后预热的应用层行为。

直接围绕父级 reads 下的实现构造替身；CMS 领域写入和真实 D1 场景在各自测试中验证。

| 路径 | 职责 |
| --- | --- |
| [services.ts](<services.ts>) | 组装真实 Repo 与受控平台替身，供领域回归用例复用 |
| [blog-entry-artifacts.test.ts](<blog-entry-artifacts.test.ts>) | 发布条件、精简 HTML/目录和摘要提取 |
| [blog-list-artifacts.test.ts](<blog-list-artifacts.test.ts>) | 作者/标签列表、页数与 locale 差异 |
| [current-docs-page.test.ts](<current-docs-page.test.ts>) | 路径解析缓存、重定向标签与紧凑链接 |
| [docs-entry-artifacts.test.ts](<docs-entry-artifacts.test.ts>) | HTML/Markdown 字节及框架关系 |
| [warm-pages.test.ts](<warm-pages.test.ts>) | 预热 URL、locale、上限、失败与本地关闭 |

实现入口见[reads](../reads/README.md)；缓存效果由[cache.ts](../cache.ts)装配。
