# 活动签到

把日历或滚动周期签到转换为 Claims 的原生预览和持久准入命令。

[Promotion 装配](../../../composition/promotion/index.ts) 注入 Campaigns、Claims 和时钟；客户能力复用本服务，持久唯一性及奖励承诺由 Claims 保持。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 签到服务与原生契约出口 |
| [contracts.ts](contracts.ts) | 签到输入、状态和服务接口 |
| [period.ts](period.ts) | 按活动时区和最近 claim 计算日历/滚动周期 |
| [service.ts](service.ts) | 状态预览与提交复用周期，固定个人目标和前驱 |
| [period.test.ts](period.test.ts) | 时区、夏令时与滚动周期 |
| [service.test.ts](service.test.ts) | 状态/提交一致、旧收据重放和前驱处理 |

原子准入见 [Claims](../claims/README.md)，客户安全投影见 [Customer](../customer/README.md)。
