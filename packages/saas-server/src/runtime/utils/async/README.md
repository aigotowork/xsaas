# 有界异步工作

为批量存储、内容读取和使用时间戳提供分批执行与 Worker 后台工作。批大小由领域调用者选择；后台工作借当前执行上下文延长生命周期。

| 文件 | 职责 |
| --- | --- |
| [chunk.ts](chunk.ts) | 保序切分只读输入 |
| [map-in-batches.ts](map-in-batches.ts) | 每批有限并发，保持全部结果与原始索引 |
| [run-in-background.ts](run-in-background.ts) | waitUntil 挂接与失败记录，保持 server-only |
| [throttled-background-touch.ts](throttled-background-touch.ts) | 实例内按 ID 限频并安排非审计使用时间戳写入 |
| [分块测试](chunk.test.ts)、[批处理测试](map-in-batches.test.ts) | 保序、索引、输入不变与并发上限 |

缓存和请求作用域由[父目录](../README.md)的实际能力拥有；领域写入和失败顺序留在调用者，不在技术工具中复制。
