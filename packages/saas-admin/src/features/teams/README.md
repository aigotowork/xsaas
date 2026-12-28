# 工作区列表与详情路由

为个人与共享工作区提供管理员列表、详情和可恢复的列表范围导航。

[screen.tsx](<screen.tsx>) 使用共享 TeamsTable；详情通过 teams application 读取概要与关联区。界面使用工作区类型与既有服务规则区分可用操作。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 本地化列表标题、metadata 与分页表格 |
| [layout.tsx](<../../app.tsx>) | 工作区页面客户端消息范围 |
| [navigation.ts](<navigation.ts>) | 列表 URL 构造和详情返回范围校验 |
| [navigation.test.ts](<navigation.test.ts>) | 列表范围序列化与安全返回回归 |
| [[teamId]/](<[teamId]/README.md>) | 工作区详情、订阅和成员关联区 |

组件分工见 [工作区组件](<../_components/teams/README.md>)；领域约束见 [工作区模型](<../../../../../docs/identity/workspaces.md>)。
