# Cloudflare setup 私有实现

由 [provider 入口](../cloudflare.ts) 组合，用于现有项目资源核对与准备；CLI 和 UI 继续调用入口的 inspect/apply/database 操作，不直接消费本目录。入口持有按原 inspection 对象索引的 WeakMap，凭据与可变 snapshot 不序列化。

| 路径 | 职责 |
| --- | --- |
| [client.ts](client.ts) | HTTP envelope、超时、分页及不保留原始 provider 文本的安全错误 |
| [resources.ts](resources.ts) | Worker/D1/KV/R2/Queue 核对，以及 preview/apply 共用的配置 patch |
| [services.ts](services.ts) | Turnstile 与 Email 的核对/准备、Images 可选诊断 |
| [model.ts](model.ts) | 私有 inspection、snapshot、资源与服务状态的原生类型 |

resources/services 使用 client，并只接收入口传入的 snapshot；client 不反向依赖入口。入口控制请求顺序、同进程状态与部分成功后的配置保留；配置文件保存继续由 [CLI](../command.ts) 负责。修改操作语义先读 [setup 契约](../../../../../docs/setup.md)。
