# 契约 HTTP 运行时

将操作策略、可信请求事实和原生 oRPC router 接合为 HTTP 执行路径。

公开、管理及私有浏览器 HTTP 在解码输入前准入；领域绑定使用统一 operationMiddleware。生成挂载与 provider 位于选定应用的 generated 目录。

| 路径 | 职责 |
| --- | --- |
| [contracts/](contracts/README.md) | REST/RPC 的 oRPC/Hono 挂载、原生序列化和错误转换 |
| [operation.ts](operation.ts) | 公开操作守卫及 bearer/匿名分支 |
| [browser-operation.ts](browser-operation.ts) | 原生浏览器 REST 先身份、RPC 先 header/origin/body 的守卫 |
| [operation-context.ts](operation-context.ts) | 可信会话、locale、请求事实和可变 cookie/header 适配 |
| [operation-policy.ts](operation-policy.ts)、[request-policy.ts](request-policy.ts) | 策略标记、来源限制、bearer 拒绝和有界 JSON/multipart |
| [operation-trace.ts](operation-trace.ts) | HTTP 操作 span 和清理后错误归类 |
| [operation.test.ts](operation.test.ts)、[operation-context.test.ts](operation-context.test.ts)、[request-policy.test.ts](request-policy.test.ts) | 准入、cookie 回写、大小限制与执行顺序用例 |

共享准入见 [operation](../../operation/operation.ts)，管理守卫位于 [admin](../admin/README.md)，维护约束见 [HTTP guidance](../AGENTS.md)。
