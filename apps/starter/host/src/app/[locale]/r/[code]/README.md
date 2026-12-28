# 推荐分享码处理

处理本地化 `/r/[code]`，捕获注册前归因候选后跳转 `/sign-up`。

GET 使用注册限流、验证 URL locale，再调用 createApplicationReferralCandidates().capture；归因存储和有效期由 promotion 服务负责。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 请求限流、语言校验、候选捕获与注册跳转 |

候选服务装配见[推广账户装配](<../../../../../../../../packages/saas-server/src/composition/promotion/accounts.ts>)；注册消费者见[注册页](<../../(auth)/sign-up/README.md>)。
