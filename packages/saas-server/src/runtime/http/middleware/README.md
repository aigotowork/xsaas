# HTTP 准入与错误响应

为 Hono API 提供 bearer 身份解析、限流及 problem+json 错误边界。

公开和管理应用注入身份解析器；操作运行时消费本目录中间件，共用错误和 quota header 规则来自 lib/api。

| 路径 | 职责 |
| --- | --- |
| [auth.ts](<auth.ts>) | 解析 OAuth/API key，重验凭据并建立可信 principal |
| [rate-limit.ts](<rate-limit.ts>) | 匿名与已认证请求限流及 quota 响应 |
| [problem-json.ts](<problem-json.ts>) | 异常和未匹配路由的标准错误响应 |
| [invocation.ts](invocation.ts) | 在直接挂载和 gateway 的分派前安装同一调用诊断，响应带服务端关联编号与有限 Server-Timing |
| [auth.test.ts](<auth.test.ts>)、[rate-limit.test.ts](<rate-limit.test.ts>) | 身份准入与限流行为验证 |

凭据授权语义见[principal](../../operation/principal.ts)，错误协议见[错误定义](../../operation/errors.ts)。
