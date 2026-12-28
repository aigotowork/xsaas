# 身份存储声明

为原生认证和身份 Repo 提供唯一表声明；认证规则与请求身份由 [Auth](../auth/README.md) 和 [Sessions](../sessions/README.md) 拥有。

| 文件 | 职责 |
| --- | --- |
| [user-schema.ts](user-schema.ts) | 用户、凭据、原生 session、验证 proof 和 passkey 表 |
| [registration-schema.ts](registration-schema.ts) | 注册 blocklist 的类型、规范化值和唯一索引 |

[基础 schema](../../../runtime/storage/schema.ts) 组合这些表与跨领域关系，应用显式选择 schema 和各自的迁移历史。本目录不取得数据库会话；[Repo](../repository/README.md) 使用注入的当前会话。
