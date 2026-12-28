# 团队邀请令牌

生成邀请使用的随机 bearer token，并提供单向哈希。

[Teams 装配](../../../composition/teams/index.ts) 注入生成/哈希能力，[邮件装配](../../../composition/communications/email.ts) 复用哈希；邀请服务只持久化哈希。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 令牌操作的命名导出 |
| [tokens.ts](tokens.ts) | 复用随机令牌工具，生成邀请令牌并计算 SHA-256 哈希 |

邀请业务进入 [invitations](../invitations/README.md)，依赖注入接口见 [contracts.ts](../contracts.ts)。
