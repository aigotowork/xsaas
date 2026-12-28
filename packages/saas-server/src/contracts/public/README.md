# 公开操作契约

声明公开操作的路由、输入输出、受众、scope 和 Action 选择，并在唯一域根关联实现与能力提供者。

[API routes](../../runtime/http/routes/README.md)实现声明；文档生成和客户端生成以 publicContractDomains 为来源，MCP 从公开文档派生。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 公开域注册、上下文装配描述与合并契约 |
| [api-keys.ts](<api-keys.ts>)、[credential.ts](<credential.ts>)、[me.ts](<me.ts>) | 凭据、当前账户和会话契约 |
| [teams.ts](<teams.ts>)、[members.ts](<members.ts>)、[invitations.ts](<invitations.ts>) | 团队、成员与邀请契约 |
| [billing.ts](<billing.ts>)、[billing-platform.ts](<billing-platform.ts>) | 订阅查询及计费资产、历史和 Checkout |
| [promotion.ts](<promotion.ts>) | 客户活动、领取、奖励及概览 |
| [content.ts](<content.ts>)、[feedback.ts](<feedback.ts>) | 公开搜索与反馈，保留所选既有地址 |
| [api-keys.test.ts](<api-keys.test.ts>) | 密钥契约输入和 scope 验证 |

恢复操作从[authentication](../authentication/README.md)并入；构造策略见[publicOperation](../public-operation.ts)。
