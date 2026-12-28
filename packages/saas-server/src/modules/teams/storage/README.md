# 团队存储声明

[team-schema.ts](team-schema.ts) 拥有团队、成员关系、角色、邀请和试用保留记录的唯一表声明。实时权限、邀请可见性和工作区规则由 [Teams](../README.md) 拥有，[Repo](../repository/README.md) 拥有查询与原子 batch。

[基础 schema](../../../runtime/storage/schema.ts) 聚合表与跨领域关系供应用选择；本目录不读取当前身份或数据库 binding。各应用保留自己的迁移历史，表声明复用不授权重排或重新生成历史。
