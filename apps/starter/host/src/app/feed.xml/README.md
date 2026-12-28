# 博客 RSS 路由

为 `/feed.xml` 提供指定语言的博客 RSS，供订阅客户端使用。

GET 校验 locale 查询参数，调用 buildBlogFeed 与 application 内容服务；关闭来源返回 404，读取不可用返回 503。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 语言选择、feed 生成与不缓存响应 |

订阅入口见[更新页](<../[locale]/(marketing)/changelog/README.md>)；内容来源见[内容服务](<../../../../../../packages/saas-server/src/modules/content/README.md>)。
