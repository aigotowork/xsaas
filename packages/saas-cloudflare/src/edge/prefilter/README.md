# HTML 缓存轻量筛选入口

为 Worker 启动热路径导出页面候选筛选，避免引入存储、清理和追踪适配。

[Worker](../../../../../apps/starter/host/worker-entrypoint.ts)直接导入此入口，实际纯判断由父级 edge-html-cache-prefilter 实现。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 导出 mayBeStoredHtmlPage 的启动安全入口 |

判断实现见[edge-html-cache-prefilter.ts](../edge-html-cache-prefilter.ts)，完整缓存能力见[父目录](../README.md)。
