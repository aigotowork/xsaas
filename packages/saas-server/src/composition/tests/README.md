# 传输应用装配测试

验证公开、管理和 HTTP 应用的实例隔离、惰性加载与请求内能力取得。

测试 application 的总入口工厂；MCP 以注入替身观察同一 API 图的复用，领域行为由各自测试覆盖。

| 路径 | 职责 |
| --- | --- |
| [public.test.ts](<public.test.ts>) | 公开 API 与 MCP 的共用实例、并发初始化和失败重试 |
| [admin.test.ts](<admin.test.ts>) | 管理图、凭据回调、生成 provider 图注入及每调用 operation 传递 |
| [http.test.ts](<http.test.ts>) | 网关保持传入公开图，按请求加载认证/私有/资源能力 |
| [http-operation.test.ts](http-operation.test.ts) | HTTP 依赖惰性构造及原生能力/audience guard 的实时调用与拒绝传播 |
| [services.test.ts](services.test.ts) | 两个应用/请求的原生服务、actor 和存储隔离，按需取得与实时授权/写入 |

工厂结构见[应用入口](../README.md)，具体装配见[public.ts](../public.ts)、[admin.ts](../admin.ts)和[http.ts](../http.ts)。
