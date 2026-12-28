# 缓存词汇与声明

按独立叶子导出缓存 header、tag、TTL、KV key 空间与清理结果词汇。这里没有统一 barrel；不同消费者的加载环境不能被目录分组合并。

| 文件 | 职责 |
| --- | --- |
| [cache-control.ts](cache-control.ts) | Worker/HTTP 响应缓存指令及共享 TTL |
| [cache-tags.ts](cache-tags.ts)、[cache-tags.test.ts](cache-tags.test.ts) | 稳定缓存标签与测试 |
| [data-cache.ts](data-cache.ts) | 数据缓存声明，也由 Vite 工具直读 |
| [edge-html-cache.ts](edge-html-cache.ts) | 边缘 HTML 缓存声明，保持原生 Node 可读 |
| [cache-purge.ts](cache-purge.ts) | 缓存清理结果词汇 |
| [kv-prefixes.ts](kv-prefixes.ts) | KV key 空间声明 |

修改实际指令前读 [边缘缓存](../../../../../../docs/runtime/edge-caching.md) 和 [Worker 热路径](../../../../../../docs/runtime/worker-hot-path-and-bundle-size.md)。缓存 I/O 与清理编排不属于本目录；返回 [共享常量](../../../policy/README.md)。
