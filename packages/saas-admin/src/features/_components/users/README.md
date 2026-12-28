# 用户管理组件

为 `/admin` 用户列表及用户详情提供身份概要、关联工作区和凭据界面。

[后台首页](<../../screen.tsx>) 使用 UsersTable；[用户详情](<../../users/[userId]/screen.tsx>) 组合多个服务器关联区。列表和 mutation 消费生成的 administration Actions，服务端读取使用 identity application 装配。

| 路径 | 职责 |
| --- | --- |
| [users-table.tsx](<users-table.tsx>) | 用户筛选、服务端分页与详情导航 |
| [columns.tsx](<columns.tsx>) | 用户列表字段和详情入口 |
| [user-list-scope.ts](<user-list-scope.ts>) | 用户集合查询与安全返回路径 |
| [user-list-scope.test.ts](<user-list-scope.test.ts>) | 列表范围和返回 URL 回归 |
| [user-overview.tsx](<user-overview.tsx>) | 身份、联系方式、账户与认证方式概要 |
| [user-credentials-section.tsx](<user-credentials-section.tsx>) | 读取密钥、连接应用和工作区关联区 |
| [user-api-keys.tsx](<user-api-keys.tsx>) | 用户密钥到共享台账的适配 |
| [user-connected-apps.tsx](<user-connected-apps.tsx>) | OAuth 授权及撤销操作 |
| [user-teams.tsx](<user-teams.tsx>) | 工作区归属、角色与成员移除 |
| [access/](<access/README.md>) | 封禁、解封、影响与结果反馈 |
| [identity/](<identity/README.md>) | 原生认证方法、会话和身份凭据证据 |
| [layouts/](<layouts/README.md>) | 用户概要的响应式区域布局 |

身份服务入口见 [identity 装配](<../../../../../saas-server/src/composition/identity/README.md>)；访问处理边界见 [封禁与注册限制](<../../../../../../docs/identity/suspension-and-blocklist.md>)。
