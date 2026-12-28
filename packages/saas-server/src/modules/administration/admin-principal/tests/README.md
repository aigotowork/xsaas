# 实时管理员能力测试

验证管理员权限取自当前持久化身份，并受凭据受众和内部 scope 进一步限制。

测试父级服务，通过独立 store 与 principal 构造覆盖降权、封禁、删除和读取失败。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](<service.test.ts>) | 实时角色、team 受众、scope 细节披露和实例隔离 |

能力声明与实现从[父目录](../README.md)进入；scope 目录见[admin-scopes](../../../../runtime/operation/admin-scopes.ts)。
