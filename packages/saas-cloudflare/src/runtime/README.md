# Worker 请求与资源运行时

为 Worker、身份服务、操作入口和数据库适配提供请求级资源能力。纯可信元数据 codec 与实际绑定读取分开，框架 headers/cookies 由 Vinext 适配。

| 路径 | 职责 |
| --- | --- |
| [cloudflare-context.ts](<cloudflare-context.ts>) | Worker 绑定与显式传入的可信请求元数据 |
| [cf-context-fields.ts](<cf-context-fields.ts>) | Worker 转发字段的唯一白名单及编码/解码 |
| [request-read-scope.ts](<request-read-scope.ts>) | 单次只读调用共享资源，变更调用屏蔽继承读缓存 |
| [data-cache-scope.ts](<data-cache-scope.ts>) | 为非页面事件注册惰性 Vinext KV 数据缓存与执行上下文 |
| [cache.ts](<cache.ts>) | 数据缓存生命周期、标签与可等待失效 |
| [kv-record.ts](<kv-record.ts>) | 带哈希键及过期校验的 KV 记录 |
| [kv-api-key.ts](<kv-api-key.ts>) | API key principal 解析、权威存储回读及使用提示 |
| [kv-oauth-grant.ts](<kv-oauth-grant.ts>) | OAuth grant principal 快照与 generation 失效 |
| [kv-principal-cache.ts](<kv-principal-cache.ts>) | 两类 bearer 快照共用的 KV、身份及追踪操作 |
| [kv-principal-purge.ts](<kv-principal-purge.ts>) | 身份更新后协调两类 bearer 缓存清理 |
| [rate-limit.ts](<rate-limit.ts>) | KV 时间窗计数、IP 规范化与退款 |
| [readiness.ts](<readiness.ts>) | Worker 就绪探针（有界超时检查 D1/KV 绑定并输出无缓存状态响应） |
| [security-headers.ts](<security-headers.ts>) | 在响应外层补充基线安全响应头，不覆盖路由自有策略 |
| [with-rate-limit.ts](<with-rate-limit.ts>) | 操作限流配置、消耗及包装入口 |
| [validate-captcha.ts](<validate-captcha.ts>) | 按应用开关校验 Turnstile token |
| [trace.ts](<trace.ts>) | Workers span 生命周期与异常记录 |
| `*.test.ts` | 相邻覆盖 KV 快照/失效、限流、缓存、captcha 和请求隔离 |

框架边界见[Vinext utils](<../../../saas-vinext/src/utils/README.md>)；缓存规则和键空间从[服务端运行时策略](<../../../saas-server/src/runtime/policy/README.md>)进入。
