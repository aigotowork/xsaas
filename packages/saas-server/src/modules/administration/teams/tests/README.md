# 后台团队读取测试

验证注入式团队 reader 的目录、成员、邀请和安全凭据预览。

测试父级 reader，使用合成 SQLite 数据、独立角色能力和显式时钟；验证实例隔离与权限失败传播。

| 路径 | 职责 |
| --- | --- |
| [reader.test.ts](<reader.test.ts>) | 搜索去重、个人所有权、到期边界、角色名称与无秘密 key 投影 |

原生读取边界见[父目录](../README.md)，SQL 集成证据见[admin-teams-listing](../../../../../../../tests/integration/admin-teams-listing.test.ts)。
