# 团队与工作区装配

构造团队管理、工作区选择、订阅命令、试用和后台读取所需的具体依赖。

公开/私有操作、后台页面、认证和 Billing 入口消费这些能力；成员、角色、订阅与试用规则由所属领域拥有。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 团队服务、管理能力、操作上下文与成功事实归因 |
| [caller.ts](caller.ts) | 无邀请/命令/Billing 依赖的当前用户可见团队读取；完整服务与窄服务复用同一 caller 规则 |
| [workspaces.ts](<workspaces.ts>) | 无浏览器授权依赖的个人工作区供应，供会话 hydration 和 onboarding 使用 |
| [selection.ts](selection.ts) | real-cookie guard、当前成员资格和 D1 session 团队选择 |
| [membership.ts](membership.ts)、[authority.ts](authority.ts) | 唯一的实时 D1 membership/custom-role/workspace policy 与 bearer audience guard；GET/HEAD scope 去重，POST 写后重读，Vinext 仅兼容导出 |
| [browser-reads.ts](browser-reads.ts)、[browser-reads.test.ts](browser-reads.test.ts) | 团队管理、工作区计费、当前在售商品和 key 恢复读取；授权、关闭功能与实时成员资格回归 |
| [administration.ts](<administration.ts>) | 后台团队目录 reader 与角色能力 |
| [billing.ts](<billing.ts>) | 后台订阅管理、Stripe 与调度效果 |
| [subscriptions.ts](<subscriptions.ts>) | 客户订阅命令、折扣、价格和试用能力 |
| [trials.ts](<trials.ts>) | Trial Repo, Stripe adapter and trial service composition |
| [subscriptions.test.ts](<subscriptions.test.ts>) | 订阅装配与目录/价格能力的衔接验证 |

原生能力见[Teams](../../modules/teams/README.md)，独立 Repo 由该 application 注入；订阅状态及权益规则见[Billing](../../modules/billing/README.md)。

邀请准入从 [registration](../identity/registration.ts) 取得窄能力，账户凭据管理仍可消费 Teams 管理服务；邀请路径不反向获取账户管理装配。

应用可只选择 canonical `workspace-selection` 与 caller 子组；Starter 完整合同重新组合唯一子声明。caller 保留 guest、personal owner、受众、成员有效期和自定义角色归属规则，不能以 dashboard 管理权限代替资料协作可见性。当前共享 guard/authority 仍由原生实时身份实现拥有。个人工作区供应可借用调用方的 db/clock，以免同一身份或 onboarding 用例另取资源。

membership 的 ActiveTeamMembership 来自纯模型，selection procedure 的 TeamSelection 来自原生能力合同；这两个选装消费者不经完整 Team service 聚合入口引入邀请/管理实现。cookie 选择复用 `identity/session.ts` 的窄 selection，完整 Account/Team 写入和 scheduler 则继续使用 `identity/session-lifecycle.ts` 的真实 bearer 失效效果。权限算法、请求读寿命和原子写入规则未被复制。

操作上下文把 `operation.getLocale` 作为邀请文案读取端口传入团队服务；无操作上下文的可信内部调用使用当前 actor 的有效偏好语言或应用默认语言。共享服务不读取框架 locale I/O。

浏览器读取契约由 [WorkspaceReads](../../modules/teams/browser-read-contracts.ts) 唯一声明。工厂本身不读取身份或存储；每次调用先准入，再使用原生 team/key guard。关闭计费时保留团队与管理权限视图，跳过订阅/试用工作。商品列表仅包含当前目录的 sales，原生 readiness 共用一次请求内 checkout 可用性读取；历史定义仍由购买恢复入口消费。

`getTeamManagementView` 使用原生 `getTeamMemberManagementData` 的实时 dashboard 权限和邀请可见性，再读取该团队。返回的 `TeamManagementView` 直接保留 `Workspace` 的创建时间，以及同一份成员、邀请和 `canRevokeInvitations` 值。
