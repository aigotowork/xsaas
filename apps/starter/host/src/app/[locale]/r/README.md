# 推荐分享链接路由

承接注册前的推荐分享 URL，并转入本地化注册页面。

App Router 将分享码交给动态子路由；归因候选捕获使用 promotion application 装配。

| 路径 | 职责 |
| --- | --- |
| [[code]/](<[code]/README.md>) | 按分享码捕获候选归因并跳转注册 |

归因来源见[推广账户装配](<../../../../../../../packages/saas-server/src/composition/promotion/accounts.ts>)；规则与流程见[推广设计](<../../../../../../../docs/promotion/README.md>)。
