# OAuth 应用镜像存储

[oauth-schema.ts](oauth-schema.ts) 拥有客户端镜像、所有者、验证和续期字段的表声明。[OAuth Repo](../repository/README.md) 负责持久化，协议 token 和授权存储继续由原生 provider 拥有。

[基础 schema](../../../runtime/storage/schema.ts) 汇总本表和用户/团队关系供应用选择。本目录不访问 provider KV 或数据库 binding，也不拥有各应用的迁移历史。
