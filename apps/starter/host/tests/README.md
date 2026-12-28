# 宿主配置与 Worker 接入回归

覆盖宿主配置的文件系统隔离边界，以及应用 Worker 入口和共享分流实现之间的接入行为。配置测试使用独立临时目录；Worker 测试使用隔离的网关、缓存、事件和追踪替身。

| 路径 | 职责 |
| --- | --- |
| [worker-entrypoint-tracing.test.ts](<worker-entrypoint-tracing.test.ts>) | 覆盖请求分流、可信协议/IP 头、缓存与 span 结果 |
| [development-runtime.test.ts](<development-runtime.test.ts>) | 默认值、构建/预览隔离、应用缓存边界及实际符号链接处理 |

配置契约见[共享 development-runtime](<../../../../packages/tooling/src/build/host-development-runtime.ts>)；应用绑定见[Worker 入口](<../worker-entrypoint.ts>)；分流实现见[共享 Worker](<../../../../packages/saas-vinext/src/worker.ts>)。相邻页面与 handler 的测试仍放在各自源目录。
