# 调度与维护装配

为生产者、后台诊断、cron 和 Queue 消费构造当前任务周期内的调度能力。

Worker 在调用期间取得 worker/runner；业务工厂取得 SchedulerService。领域能力使用惰性导入，并按配置选择维护工作。

`cmsPublish` 使用现有 authoring/publishing 工厂，`cmsRepurge` 使用 cache 工厂；两者不构造完整 CMS 或框架效果。领域发布检查、排期版本、KV/CDN purge 和原生 Queue 失败/重试合同保持不变。[worker.test.ts](worker.test.ts) 对完整 CMS 图设置失败反例，中央尚未执行本次新增覆盖。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | D1、Queue、时钟、ID 与 Cloudflare 诊断适配 |
| [worker.ts](<worker.ts>) | 任务分发、领域维护及 KV pacing 依赖 |
| [retention.ts](<retention.ts>) | 跨领域记录清理与 R2 孤儿附件依赖 |

时序和重试契约见[Scheduler](../../modules/scheduler/README.md)，平台入口见[Worker](../../../../../apps/starter/host/worker-entrypoint.ts)。
