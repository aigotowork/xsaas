# 注册准入测试

验证 Auth 的邮箱注册阻止门禁，确保每次准入使用当前策略。

Vitest 使用注入的注册存储调用 [blocked-email-guard.ts](../blocked-email-guard.ts)，核对拒绝语义和存储故障传播。

| 路径 | 职责 |
| --- | --- |
| [registration.test.ts](registration.test.ts) | 不保留过期允许结论、沿用调用方拒绝键、存储失败不得放行 |
| [registration-pattern.test.ts](registration-pattern.test.ts) | 注册邮箱模式解析、预览过滤与有界匹配候选共用语义 |

修改端口看 [ports.ts](../ports.ts)；数据库匹配实现在 [Identity Repo](../../repository/README.md)，总体边界见 [Auth](../README.md)。
