# Billing 能力边界测试

验证顶层 Billing 服务使用显式能力，并在触碰存储或供应商前完成正确准入。

Vitest 以替代 authority、runtime 和业务注册构造服务；这些测试覆盖注入边界，不代表真实 D1 或供应商验证。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 客户拒绝、bearer 用量拒绝、容量采集器注册及团队镜像授权目标 |

服务装配看 [service.ts](../service.ts)，真实业务采集与执行约束见 [Billing](../README.md)。
