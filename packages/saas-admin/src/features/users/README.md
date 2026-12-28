# 用户详情路由层

组织单个用户的管理员详情；用户集合列表由后台 `/admin` 首页承载。

[UsersTable](<../_components/users/users-table.tsx>) 生成详情链接；本层 layout 提供用户消息范围，实际身份与访问处理在动态详情页和共享用户组件。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<../../app.tsx>) | 用户详情客户端消息范围 |
| [[userId]/](<[userId]/README.md>) | 身份、访问、凭据及关联工作区详情 |

用户列表入口见 [后台首页](<../screen.tsx>)；共享组件分工见 [用户组件](<../_components/users/README.md>)。
