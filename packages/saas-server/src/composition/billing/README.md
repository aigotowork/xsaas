# 计费能力装配

选择商业目录、供应商、存储、权限与后提交效果，为客户和后台提供 Billing 能力。

公开/私有操作、后台页面、Stripe 入口和 scheduler 消费这些工厂；领域计算由 Billing、Promotion 与 Teams 各自拥有。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts)、[application.ts](application.ts) | 读取选定应用的原生安装与工厂；未安装明确拒绝，构造输入显式持有本次 db/instant |
| [selection.ts](selection.ts) | 未安装的原生选择合同，独立于完整 Billing 的 producer 类型图 |
| [index.ts](<index.ts>) | Billing 运行时、服务、维护、团队和检查器读取能力 |
| [access.ts](access.ts) | 将当前身份、实时团队权限、bearer audience/scope 和原生 Billing target 规则接入应用服务 |
| [administration.ts](<administration.ts>) | 实时后台权限、客户工作区和商品说明依赖 |
| [subscriptions.ts](subscriptions.ts) | 选择订阅 Repo、Stripe 及缓存读取，注入订阅领域工厂 |
| [stripe.ts](<stripe.ts>) | 订阅与商业 Stripe 事件分发、分析及延后任务衔接 |

规则入口见[Billing](../../modules/billing/README.md)，后台边界见[管理 Billing](../../modules/administration/billing/README.md)。

唯一选择来自 `@xsaas/app/server/billing.ts`。Starter 显式选择现有空业务 adapters、真实 catalog/provider/runtime；Example 不安装 Billing。customer 与 staff scope 将同一个 invocation 输入交给 adapters/runtime；订阅、Team seats/trials、promotion/恢复、scheduler 维护、Stripe webhook、资源发现、pricing、Analytics commerce 和 sandbox 保留原入口并读取同一应用选择。seats 来自原 catalog/runtime 权益，不能从空 adapters 数组推断席位策略。原始 webhook 签名、未配置回复及重试边界仍由原生入口拥有。

注册不保留用户、Request 或数据库 session。调用方明确给出 db 时原样复用；显式 database 才创建该 binding 的 primary session。应用工厂显式把所需能力交给中立的 Analytics/Checkout 装配，不反向调用再次选择应用的默认组合。历史/金额/幂等与授权规则仍由原领域拥有；实际接收状态由迁移中央验证记录拥有。
