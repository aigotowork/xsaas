# 调度存储与诊断适配

把 Cloudflare Queue 预览接到 scheduler 端口。D1 持久化与后台查询由独立的 [SchedulerRepo](../repository/README.md) 提供。

[调度装配](../../../composition/scheduler/README.md)注入当前数据库、账户配置和 API 客户端；领域服务消费存储与诊断能力。

| 路径 | 职责 |
| --- | --- |
| [cloudflare.ts](<cloudflare.ts>) | 按配置选择 Queue 并读取有界预览、映射诊断错误 |

必需接口见[ports](../ports.ts)，时序与恢复语义见[父目录](../README.md)。
