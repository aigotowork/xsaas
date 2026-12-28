# 交互式 API 浏览页

在 `/swagger` 提供显式打开的 Swagger API 浏览器。

服务器页面供应说明、下载入口与翻译标签；SwaggerFrame 按需加载同源静态 UI，关闭 iframe 时卸载其内存授权状态。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 页面元数据、请求提示与 OpenAPI 下载链接 |
| [swagger-frame.tsx](<swagger-frame.tsx>) | iframe 开关、握手、超时及失败重试 |

隔离与资源约定见[API 浏览器设计](<../../../../../../../../docs/api/reference-ui.md>)；静态阅读入口见[API 参考页](<../docs/api/README.md>)。
