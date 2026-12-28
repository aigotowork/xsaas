# 工作区页面

根据当前会话工作区显示个人或共享工作区入口，并承载计费、团队与营销页面。

`DashboardScreen` 消费真实会话与公开配置；应用路由组合提供准入、侧栏和翻译。领域读写通过同一契约生成的 HTTP 投影完成。

| 路径 | 职责 |
| --- | --- |
| [dashboard-screen.tsx](dashboard-screen.tsx) | 显示当前工作区及计费、API/MCP、团队入口 |
| [billing/](billing/README.md) | 个人计费入口与共享工作区计费视图 |
| [teams/](teams/README.md) | 共享团队列表、创建和成员管理 |
| [promotions/](promotions/README.md) | 个人营销参与与奖励历史 |

继续阅读：[工作区策略](../../../../saas-server/src/modules/workspaces/README.md)；[工作区模式](../../../../../docs/identity/workspaces.md)。
