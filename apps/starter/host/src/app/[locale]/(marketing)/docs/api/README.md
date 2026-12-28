# 公共 API 参考页

`/docs/api` 是可检索的接口目录；每个接口的参数、示例、响应和 MCP 工具名在独立详情页服务端渲染。

页面消费同一份 OpenAPI 构建结果；共享 reference reader 在传给目录组件前只选摘要字段，客户端过滤只控制目录条目的可见性。详情路径、搜索、Markdown 与站点发现均从 operationId 派生。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 轻量接口目录、筛选与折叠的协议说明 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | API 参考分享图片 |
| [_components/](<_components/README.md>) | 操作、schema、代码预览与过滤器 |
| [operations/](operations/README.md) | operationId 对应的单接口正文与元数据 |
| [errors/](<errors/README.md>) | 问题响应与字段错误代码说明 |

契约生成链见[API 内部结构](<../../../../../../../../../docs/api/internals.md>)；交互式浏览器见[Swagger 页面](<../../swagger/README.md>)。
