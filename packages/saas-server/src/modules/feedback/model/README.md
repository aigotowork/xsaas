# Feedback 领域值

[contracts.ts](contracts.ts) 拥有提交记录、联系意图及处理状态的领域表示；沿用已有输入 schema 的相同值，不重复维护输入字段。[index.ts](index.ts) 向 Service 和 [FeedbackRepo](../repository/README.md) 暴露纯类型。

领域值不依赖数据库表。幂等仲裁、处理版本比较交换及联系恢复的持久化保证由 Repo 契约声明，业务准入与效果编排留在 [Feedback Service](../README.md)。
