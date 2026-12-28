# 账户封禁存储

[ban-schema.ts](ban-schema.ts) 拥有封禁与解封的审计表声明。当前账户状态由 Identity 的用户表拥有，账户管理 Repo 负责审计事实的写入和读取。

[基础 schema](../../../runtime/storage/schema.ts) 汇总此声明和关系，应用的 `db/schema.ts` 选择导出；本目录不选择 binding 或执行迁移。迁移 SQL、snapshot 与 journal 由各应用保留，变更前读 [迁移指南](../../../../../../docs/data/migrations.md)。
