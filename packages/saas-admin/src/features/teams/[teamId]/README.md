# 工作区详情入口

按工作区 ID 展示概要、订阅和成员/邀请/密钥关联区，保留原列表范围。

TeamsTable 导航至此；页面用 React cache 复用授权后的概要读取，缺失对象返回 notFound；关联区经 Suspense 独立读取，复用共享工作区组件。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | metadata/概要读取、类型提示、返回导航和详情区组合 |

详情组件见 [团队组件](<../../_components/teams/README.md>)；读取合同由 [工作区管理装配](<../../../../../saas-server/src/composition/teams/administration.ts>) 连接领域服务。
