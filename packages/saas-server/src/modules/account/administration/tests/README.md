# 账户管理测试

验证父级账户管理服务的凭据权限、角色变更和封禁清理行为。

由 Vitest 加载，测试直接构造管理能力；客户 Key 投影测试另通过共享 SQLite D1 fixture 执行真实 SQL。

| 路径 | 职责 |
| --- | --- |
| [admin-api-keys.test.ts](admin-api-keys.test.ts) | 内部 Key 签发、作用域隔离和批量撤销 |
| [admin-customer-api-keys.test.ts](admin-customer-api-keys.test.ts) | 客户 Key 安全投影、分页、审计和实时管理员校验 |
| [ban.test.ts](ban.test.ts) | 持久封禁优先、重复清理、独立失败与通知归属 |
| [users.test.ts](users.test.ts) | 升降权、凭据撤销、会话刷新及用户资料投影 |

定位行为先读 [管理服务说明](../README.md)与 [原生契约](../contracts.ts)；跨存储验证归根目录 [测试体系](../../../../../../../docs/development/testing.md)。
