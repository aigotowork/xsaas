# 运行时策略声明

为 Worker、服务、构建工具和原生 Node 消费者提供技术词汇与预算。使用者按叶子导入；声明本身不执行缓存清理或后台任务。

| 入口 | 职责 |
| --- | --- |
| [cache](cache/README.md) | 缓存响应指令、tag、TTL、KV key 空间和清理结果 |
| [retention.ts](retention.ts) | 清理节奏、删除预算、CMS 版本积压及 R2 孤儿扫描界限 |
| [invocation.ts](invocation.ts) | import-free 的关联头名和有限责任阶段；wire schema 由 contracts 拥有，Worker 不为头常量加载 Zod |

[Maintenance](../../modules/maintenance/README.md) 消费保留预算并执行规则，[Cloudflare edge](../../../../saas-cloudflare/src/edge/README.md) 消费缓存声明。业务规则见所属 [领域](../../modules/README.md)，产品事实由应用配置拥有；不得为共享短常量建立混合加载环境的统一 barrel。
