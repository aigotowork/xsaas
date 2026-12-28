# 功能覆盖存储声明

[feature-flags-schema.ts](feature-flags-schema.ts) 拥有功能覆盖当前值/版本和追加式变更历史表。历史保留 actor、reason、前后值与版本，actor 标识不因账户删除丢失。

选定应用的 feature store 负责读取与 CAS 审计写入，[共享 selector](../policy/features.ts) 解释覆盖意图和配置就绪状态。本目录只声明表，不读取环境、数据库或当前管理员。

[基础 schema](../../../runtime/storage/schema.ts) 将声明交应用选择，schema 变更遵循 [各应用迁移流程](../../../../../../docs/data/migrations.md)。配置职责回到 [上级入口](../README.md)。
