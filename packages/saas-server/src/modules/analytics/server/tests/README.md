# 分析服务依赖测试

验证原生分析服务的实例隔离、后提交失败边界和可靠交付状态。

通过注入 store、Queue、配置、transport 与时钟观察父级服务，不把供应商 HTTP 接受视为报表已出现。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](<service.test.ts>) | 构造无 I/O、原始事实固定、claim、撤回同意、未知结果、重试与恢复 |

实现和端口见[父目录](../README.md)，纯重试策略见 [policy/delivery.ts](../../policy/delivery.ts)，对应回归见 [delivery.test.ts](../delivery.test.ts)。
