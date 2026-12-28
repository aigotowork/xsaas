# 身份纯策略

为原生认证、管理读取和输入校验提供共享词汇与界限，不选择当前身份或访问数据库。

| 文件 | 职责 |
| --- | --- |
| [roles.ts](roles.ts) | 用户/管理员角色值及其类型 |
| [password.ts](password.ts) | 密码输入长度界限 |
| [admin-identity.ts](admin-identity.ts) | 员工 session 分页、诊断条目和设备元数据上限 |

[Auth](../auth/README.md) 与 schemas 复用密码和角色声明，[原生身份管理](../../account/administration/native-identity/README.md) 复用读取预算。角色词汇不能代替 live-admin、封禁或团队权限判定；实时事实由 [Identity Repo](../repository/README.md) 提供。
