# 工作区计费管理

供管理员定位个人或共享工作区客户，并查看其权益、余额、来源与人工操作。

客户目录调用 `readAssetWorkspaces`；详情组合管理计费读取与生成的授权、调整、撤销 Actions。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 按客户信息与工作区种类搜索，使用服务端游标分页。 |
| [_components/](<_components/README.md>) | 资产概览、历史、资源来源和人工操作表单。 |
| [[workspaceId]/](<[workspaceId]/README.md>) | 工作区或资源目标详情及上下文操作/履约深链。 |

工作区归属见 [身份与工作区](<../../../../../../docs/identity/workspaces.md>)；人工计费行为见 [后台计费设计](<../../../../../../docs/billing/administration.md>)。
