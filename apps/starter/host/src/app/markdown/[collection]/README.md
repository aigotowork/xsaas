# Markdown 集合路由

将 Markdown 请求按 collection 参数交给路径处理器。

当前处理器接受 blog 和 docs；Docs 经统一 Docs 路线解析，Blog 经统一内容服务读取。

| 路径 | 职责 |
| --- | --- |
| [[...path]/](<[...path]/README.md>) | 解析路径、语言、重定向及下载选项 |

支持的内容表示见[内容服务](<../../../../../../../packages/saas-server/src/modules/content/README.md>)；路径构造工具见[Markdown 页面工具](<../../../../../../../packages/saas-server/src/modules/content/representations/index.ts>)。
