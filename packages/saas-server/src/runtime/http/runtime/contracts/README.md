# 原生契约 HTTP 适配

将原生 oRPC procedure 挂到 Hono。守卫先准入，再构造可信 provider，由原生 handler 解码、校验并执行。

| 路径 | 职责 |
| --- | --- |
| [contract-routes.ts](contract-routes.ts) | 按声明 method/path 挂载 public/admin REST 与既有私有 HTTP |
| [browser-rpc-routes.ts](browser-rpc-routes.ts) | 从原生元数据派生 cookie RPC，包住 provider/procedure 的请求作用域 |
| [contract-errors.ts](contract-errors.ts) | 清理契约异常并提供不含输入值的字段错误 |
| [browser-errors.ts](browser-errors.ts) | 在统一 problem 上增加本地化 Action 反馈、稳定 reason 及不含输入值的原生字段错误 |
| [lazy-dispatch.ts](lazy-dispatch.ts) | 由 canonical 生成声明提供 operation/domain，在既有惰性 await 前标记模块取得，保留当前调用与原生 Request |
| [contract-routes.test.ts](contract-routes.test.ts)、[browser-rpc-routes.test.ts](browser-rpc-routes.test.ts) | 原生值往返、输入输出验证、秘密清理及准入顺序用例 |

RPC 使用原生 serializer 保留 Date、Map、Set、undefined 和 File；不把 Action 输入改造成 REST 的新形状。详细输入仍为 `{params,query,body}`。原生 `type<T>()` 不执行响应校验，Zod output 则在边界验证。

RPCLink 与 RPCHandler 共用纯 [serialization 配置](../../../../contracts/browser-rpc-serialization.ts)。显式 `undefined` 对象属性使用原生 UNDEFINED tag/null 编码，区别于缺失属性；解码和非法 tag 值拒绝仍调用原生 serializer。multipart、文件字节和其他原生类型继续由 oRPC 处理，body 准入只读取有界克隆。

浏览器错误仅传递原生 issue 的路径和本地化消息；纯 HTTP Action 包装将其还原为嵌套输入键和 `_errors`，同时保留通用 serverError。字段格式与客户端输入类型对齐，不返回原生 ValidationError 的 cause/data。

problem 的 requestId/phase 在本地也贯通浏览器，不依赖 cf-ray。原生 decoder 的未知 I/O cause 保留 fault/原栈；已完成 body 读取后的原生 serializer envelope 拒绝、语法与 schema 错误仍为400。只观察现有 decoder body 回调完成，不增加 clone/read；procedure 自身 SyntaxError 不归为坏输入。输出验证先净化再交日志与原 span。精确字段、阶段含义和真实接收边界见[tracing](../../../../../../../docs/runtime/tracing.md)。

稳定错误协议由 [operation](../../../operation/README.md)拥有；cookie 策略见 [browser-http.ts](../../../../contracts/browser-http.ts)，维护约束见 [HTTP guidance](../../AGENTS.md)。
