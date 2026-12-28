# MCP 传输

从构建期 OpenAPI 派生工具并把工具调用转换为对应 API 请求；公开与管理端分别建立准入边界。

[公开应用](../../composition/public.ts)和[管理应用](../../composition/admin.ts)惰性构造 MCP，向其传入同一 API 实例和 bearer 解析器。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 公开 MCP handler 与自定义工具扩展点 |
| [admin.ts](<admin.ts>) | 管理 MCP handler、实时管理员及内部 scope 准入 |
| [derived-server.ts](<derived-server.ts>) | 按文档与 principal 构造工具服务并分发到 API |
| [derive-tools.ts](<derive-tools.ts>) | 派生工具名、参数和受众筛选 |
| [tool-overrides.ts](<tool-overrides.ts>) | 维护显式工具覆盖 |
| [tool-request.ts](<tool-request.ts>) | 工具参数转 HTTP 请求及响应转工具结果 |
| [principal.ts](<principal.ts>) | 解析 MCP 请求继承或显式 bearer 身份 |
| [derive-tools.test.ts](<derive-tools.test.ts>) | 同目录 *.test.ts 覆盖派生、请求、身份与公开/管理 handler |

工具选择与扩展见[API 内部设计](../../../../../docs/api/internals.md)，操作事实源见[contracts](../../contracts/README.md)。
