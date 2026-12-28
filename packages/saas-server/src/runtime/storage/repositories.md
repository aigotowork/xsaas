# 持久化 Repo

通过原生 TypeScript 契约表达存储意图，接收 application 注入的数据库会话。Service 只依赖接口；查询、行映射与原子提交由对应 Repo 实现。

| 路径 | 职责 |
| --- | --- |
| [notifications/](../../modules/notifications/repository/README.md) | 通知原子发布、快照、个人收据及保留清理 |
| [feedback/](../../modules/feedback/repository/README.md) | 提交幂等、处理版本比较交换和联系意图恢复 |
| [analytics/](../../modules/analytics/repository/README.md) | 同意上下文、事件 outbox、领取与交付恢复 |
| [teams/](../../modules/teams/repository/README.md) | 成员、邀请、容量守卫及团队原子图 |
| [workspaces/](../../modules/workspaces/repository/README.md) | 个人工作区及其唯一成员图 |
| [account/](../../modules/account/repository/README.md) | 账户设置及管理查询与持久化 |
| [identity/](../../modules/identity/repository/README.md) | 身份事实、会话生命周期与原生认证存储接入 |
| [api-keys/](../../modules/api-keys/repository/README.md) | 凭据、审计与带存活守卫的删除 |
| [oauth/](../../modules/oauth/repository/README.md) | OAuth 绑定及授权持久化 |
| [cms/](../../modules/cms/repository/README.md) | 内容、版本、计划、媒体与查询投影 |
| [billing/](../../modules/billing/repository/README.md) | 购买、支付事实、账本及原子资产提交 |
| [promotion/](../../modules/promotion/repository/README.md) | 活动、资格、奖励和优惠的持久化 |
| [email/](../../modules/email/repository/README.md) | 邮件意图、投递状态与恢复所需事实 |
| [scheduler/](../../modules/scheduler/repository/README.md) | 延后任务、调度恢复与诊断查询 |
| [maintenance/](../../modules/maintenance/repository/README.md) | 有界保留清理与跨域存储投影 |
| [database-inspector/](../../modules/diagnostics/repository/README.md) | 只读目标查询、具名解码及同会话执行计划 |
| [query/](README.md) | 原生查询投影、codec、血缘和可发现的只读声明 |

[application](../../composition/README.md) 选择 client 与生命周期；[db](../../../../../apps/starter/db/README.md) 拥有持久化声明；[lib](../../README.md) 拥有领域值与纯规则。Repo 的构造参数可以接收 DB；Service 所消费的业务存储契约不暴露 DB、SQL 或表行类型。Better Auth 等原生协议桥接的资源类型留在 Repo 内部及其 application 装配边界。

本轮 16 个 Repo 的契约、实现与实际装配已接入，分层规则已启用。具体边界见 [Repo 设计](../../../../../docs/data/repository-contracts.md)；定向验证证据与未执行范围见 [推广任务](../../../../../.controller/engineering-governance/tasks/repository-rollout.md)，不据此推断全仓或真实 provider 验收。
