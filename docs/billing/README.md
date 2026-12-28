# 计费、订阅与权益

> [文档地图](../README.md)

首次接入读 [Stripe 教程](../getting-started/services/stripe.md)，使用 [setup](../setup.md)准备测试资源。计费归属于 [工作区](../identity/workspaces.md)，[营销](../promotion/README.md)复用其奖励与权益能力；精确服务接口见 [计费服务](../../packages/saas-server/src/modules/billing/README.md)和 [目录规则](../../packages/saas-server/src/modules/billing/catalog/README.md)。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 计费接入与本地调试 | [计费接入与本地调试](setup.md) | 套餐、门户、webhook 与工作区归属 |
| 计费与权益设计 | [计费与权益设计](entitlements.md) | 版本产品、权益包、额度、积分与一致性边界 |
| 后台计费 | [后台计费](administration.md) | 运营管理、工作区诊断与人工操作 |
| 认证与 Stripe | [认证与 Stripe](auth-stripe-integration.md) | 认证插件和计费生命周期的协作 |
