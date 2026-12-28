# OAuth 客户端管理入口

为管理员查询注册 OAuth 客户端、调整认证标记或删除应用提供页面入口。

后台 layout 提供管理员边界；页面组合 AdminPage 与 [OAuth 应用表格](<../_components/oauth-apps/README.md>)，表格经生成的 administration Actions 读取和修改。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 标题、metadata 与客户端分页表格 |
| [layout.tsx](<../../app.tsx>) | OAuth 应用页的客户端消息范围 |

客户端注册和管理规则见 [OAuth 服务](<../../../../saas-server/src/modules/oauth/README.md>)；当前管理员的授权记录见 [内部 API 页面](<../api/README.md>)。
