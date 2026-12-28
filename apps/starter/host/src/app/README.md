# App Router 页面与机器路由

组织本地化站点页面、布局和机器可消费内容；Worker 将普通站点请求交给框架。

[locale] 是唯一根布局入口，使用 application 读取领域能力；根元数据与机器路由消费内容/SEO 产物。

| 路径 | 职责 |
| --- | --- |
| [[locale]/README.md](<[locale]/README.md>) | 本地化公开站点、认证、应用和后台路由 |
| [.well-known/README.md](<.well-known/README.md>) | 标准机器发现入口 |
| [agent-skills/README.md](<agent-skills/README.md>) | 面向 Agent 的技能内容 |
| [docs/README.md](<docs/README.md>) | 非本地化文档机器表示 |
| [feed.xml/README.md](<feed.xml/README.md>) | 公开内容订阅 feed |
| [llms.txt/README.md](<llms.txt/README.md>) | 面向模型的站点内容索引 |
| [markdown/README.md](<markdown/README.md>) | 页面 Markdown 表示 |
| [sitemap.ts](<sitemap.ts>) | 框架 sitemap 元数据入口 |
| [build-sitemap.ts](<build-sitemap.ts>) | 缓存 SEO sitemap 产物 |
| [robots.ts](<robots.ts>) | 按部署索引配置输出 robots |
| [globals.css](<globals.css>) | 站点全局样式入口 |
| [favicon.ico](<favicon.ico>)、[icon.svg](<icon.svg>) | 框架站点图标资源 |
| [build-sitemap.test.ts](<build-sitemap.test.ts>) | sitemap 聚合验证 |

路由选择见[渲染与导航](../../../../../docs/runtime/rendering-and-navigation.md)，非本地化入口约束见[i18n 路由](../../../../../docs/i18n/routing.md)。
