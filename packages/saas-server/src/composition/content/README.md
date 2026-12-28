# 内容来源装配

把构建期文件内容与运行时 CMS 接到统一 ContentService，并组装 blog/docs、Markdown 缓存和公开价格读取。

公开页面、搜索、SEO、feed 和机器内容入口消费这些 reader；配置选择来源，领域服务拥有可见性与统一内容语义。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 文件 manifest、CMS gateway、请求缓存与 docs reader 装配 |
| [cms.ts](<cms.ts>) | CMS gateway 的惰性原生读取适配 |
| [blog.ts](<blog.ts>) | 统一博客读取与 SEO 能力组合 |
| [markdown.ts](<markdown.ts>) | Markdown 页面 KV 缓存装配 |
| [public-site.ts](<public-site.ts>) | 公开价格、商品目录和多语言说明读取 |

内容发布操作见[根内容指南](../../../../../apps/starter/content/README.md)，原生接口见[Content](../../modules/content/README.md)。

这些短装配文件按运行时依赖和生命周期分工：index 组合虚拟内容产物与请求缓存，cms 保持首次读取时才导入 D1 reader，blog 组合 SEO，markdown 绑定 KV，public-site 按需构造账单 runtime。合并会把虚拟构建产物、Cloudflare 和账单依赖引入无关消费者，因此保持独立入口；精确能力仍由领域原生合同拥有。
