# 数据、迁移与诊断

> [文档地图](../README.md)

初始化只应用已有迁移，参见 [setup](../setup.md)。修改 schema 前必须读迁移规则；数据访问还须遵守所属 [身份](../identity/README.md)或 [计费](../billing/README.md)规则，底层质量依据见 [数据治理](../engineering-governance/database.md)。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 数据库与迁移 | [数据库与迁移](migrations.md) | D1 约束、Drizzle 生成与迁移审阅 |
| Repo 与契约设计 | [Repo 契约设计研究](repository-contracts.md) | 存储端口、领域模型、Schema 与 D1 原子性；建议方案 |
| 数据库检查设计 | [数据库检查设计](inspection.md) | 数据诊断范围与查询限制 |
| Database Studio | [Database Studio](studio.md) | 授权数据查看和操作边界 |
