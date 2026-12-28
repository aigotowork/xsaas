# 请求边界工具

为 Worker、HTTP 适配和 App Router 调用者提供请求事实与读取边界。Worker 写入可信 IP / 协议；纯常量可在启动路径导入，读取框架上下文的实现保持 server-only。

| 文件 | 职责 |
| --- | --- |
| [trusted-client-ip.ts](trusted-client-ip.ts)、[request-protocol.ts](request-protocol.ts) | 内部可信头名及应从外部请求移除的 IP 头 |
| [request-transport.ts](request-transport.ts) | 单次 invocation 的可信头读取与原生响应 Cookie 写入端口；缺少 scope 明确失败，无框架 fallback |
| [get-IP.ts](get-IP.ts) | 校验可信 IP；显式 Headers 优先，省略时读取当前传输 |
| [request-site-url.ts](request-site-url.ts) | 请求 origin 与站点 base path 组合，以及当前传输读取 |
| [cookie-security.ts](cookie-security.ts) | 从 Worker 写入的协议选择安全 cookie |
| [bounded-request-body.ts](bounded-request-body.ts) | 克隆流的字节上限与严格 UTF-8 解码 |
| [URL 测试](request-site-url.test.ts)、[cookie 测试](cookie-security.test.ts)、[作用域测试](request-transport.test.ts) | origin 回退、base path、协议、新鲜 Cookie、并发隔离与失败后恢复 |

API / MCP 不具备 App Router 请求作用域，需要显式 Headers 或受控传输回调。HTTP operation 在 admission、provider、procedure 和响应完成安装 scope，错误响应重用同一 OperationContext 能力。该能力只保存回调，不跨请求保存头、会话或响应。[Vinext](../../../../../saas-vinext/src/utils/request-transport.ts) 的完整入口安装框架回调，每次读取都包含当前可变 Cookie，保留 RSC 写限制。平台入口见 [worker-entrypoint.ts](../../../../../../apps/starter/host/worker-entrypoint.ts)，传输边界见 [API](../../http/README.md)，共享工具见[父目录](../README.md)。
