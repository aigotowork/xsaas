# 平台能力源码

被 Worker、服务装配及框架适配消费。数据库、HTTP 与缓存实现保留各自的原生接口，composition 选择所选应用的实际资源和配置。

| 路径 | 职责 |
| --- | --- |
| [database/](<database/README.md>) | 注入式 D1 会话工厂及所选应用适配 |
| [runtime/](<runtime/README.md>) | 请求读作用域、KV、安全校验、数据缓存与追踪 |
| [composition/](<composition/README.md>) | Zone、Workers Cache 与外部资源目录装配 |
| [edge/](<edge/README.md>) | 边缘 HTML 缓存、纯策略及写后清理能力 |
| [providers/](<providers/README.md>) | Cloudflare HTTP 客户端与 Zone purge |
| [observability/](<observability/README.md>) | 跨传输操作 span 与结果归类 |

选择缓存行为看[边缘缓存设计](<../../../docs/runtime/edge-caching.md>)；改 Worker 导入前读[热路径约束](<../../../docs/runtime/worker-hot-path-and-bundle-size.md>)。
