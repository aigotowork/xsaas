# Admin 生产宿主

为后台生产页面保留实时管理员准入和单一 catch-all。生产与独立 Vite 挂载同一 StarterAdminApp；功能组装拥有界面、导航、消息和 CMS 集合路由。

数据库查询及邮件内容下载继续使用原生协议；宿主不序列化业务记录或重复挂载应用提供者。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 实时管理员准入 |
| [[[...path]]/](<[[...path]]/README.md>) | 同源后台 React 入口的浏览器挂载 |
| [database/](<database/README.md>) | 保留私有 Studio 查询协议 |
| [mail/](<mail/README.md>) | 保留原始邮件与附件下载协议 |
| [_actions/](<_actions/README.md>) | 框架完成回调及原生操作回归 |
| [cms/](<cms/README.md>) | 原版本操作回归的导航 |

应用入口见[StarterAdminApp](<../../../../../../../admin/src/app.tsx>)；界面贡献见[功能组装](<../../../../../../../../../packages/saas-admin/src/composition/features.ts>)；路径归属见[路由交接](<../../../../../../../../../.controller/application-composition/xsaasr-1/admin-route-manifest.json>)。
