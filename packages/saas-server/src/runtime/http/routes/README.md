# 公开契约实现

把 public 契约绑定到注入的领域服务，为 HTTP、MCP 和生成 Actions 提供统一操作实现。

[public 域根](../../../contracts/public/index.ts)关联 router 和上下文工厂；[所选应用的生成 router](../README.md)通过 `@xsaas/app/generated/http/public-router.ts` 统一挂载，处理器负责调用与 wire 投影。

| 路径 | 职责 |
| --- | --- |
| [account/README.md](<account/README.md>) | 当前账户、会话、API key 和凭据读取 |
| [authentication/README.md](<authentication/README.md>) | 密码恢复和邮箱验证 |
| [promotion/README.md](<promotion/README.md>) | 客户营销操作及订单/奖励响应投影 |
| [teams.ts](<teams.ts>)、[members.ts](<members.ts>)、[invitations.ts](<invitations.ts>) | 团队、成员和邀请操作 |
| [billing.ts](<billing.ts>)、[billing-platform.ts](<billing-platform.ts>) | 团队订阅读取、计费资产与商业操作 |
| [content.ts](<content.ts>)、[feedback.ts](<feedback.ts>) | 文档搜索及公开反馈提交 |
| [teams.test.ts](<teams.test.ts>) | 同目录 *.test.ts 核对团队、计费和搜索传输行为 |

新操作先读[公开契约入口](../../../contracts/public/README.md)与[扩展指南](../../../../../../docs/api/extending.md)。
