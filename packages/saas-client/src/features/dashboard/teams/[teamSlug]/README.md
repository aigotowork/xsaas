# 团队详情与访问边界

按团队 slug 解析当前成员身份，展示团队资料、成员、邀请和团队密钥。

`TeamScreen` 根据会话中的成员工作区解析 slug，再读取原生 `getTeamManagementView` 快照。服务端在实时成员准入后供应原始团队、成员和可见邀请；客户端保留创建时间和管理控件，邀请撤销能力直接来自该快照。计费视图使用独立授权快照。

| 路径 | 职责 |
| --- | --- |
| [../team-screen.tsx](../team-screen.tsx) | 成员与邀请读取、权限投影及团队密钥边界 |
| [_components/](_components/README.md) | 邀请、移除、改名和密钥区块 |
| [billing/](billing/README.md) | 复用工作区计费视图的团队 URL |

继续阅读：[团队领域](../../../../../../saas-server/src/modules/teams/README.md)；[身份与工作区](../../../../../../../docs/identity/workspaces.md)。
