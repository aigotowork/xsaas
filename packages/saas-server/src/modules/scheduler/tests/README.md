# 调度原生能力测试

验证延后任务、Queue 路由、cron 维护和后台诊断的依赖与时序边界。

围绕 scheduler 工厂注入 store、Queue、时钟与领域能力；真实 D1/Queue 行为由集成测试承担。

| 路径 | 职责 |
| --- | --- |
| [fixtures.ts](<fixtures.ts>) | 构造独立依赖和观测用例 |
| [scheduler.test.ts](<scheduler.test.ts>) | 近程发送、远程持久化、按序分发及失败保留 |
| [enqueue.test.ts](<enqueue.test.ts>) | CMS 清理任务拆分与消息界限 |
| [job-handlers.test.ts](<job-handlers.test.ts>) | 各原生任务路由、失败与 legacy email 身份 |
| [worker.test.ts](<worker.test.ts>) | cron、Queue、维护独立结算和开关 |
| [paced-run.test.ts](<paced-run.test.ts>) | pacing 读写、时间及 TTL |
| [admin.test.ts](<admin.test.ts>)、[cloudflare.test.ts](<cloudflare.test.ts>) | 诊断状态与 Queue 预览 |

工厂、端口和任务声明从[父目录](../README.md)进入；应用装配见[scheduler](../../../composition/scheduler/README.md)。
