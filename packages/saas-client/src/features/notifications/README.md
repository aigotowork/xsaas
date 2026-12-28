# 个人通知收件箱

为产品的 `/notifications` 展示当前账号通知、未读数和阅读操作。应用路由负责挂载及会话门禁；通知服务负责可见性、分页和目标地址校验。

| 路径 | 职责 |
| --- | --- |
| [notifications-screen.tsx](notifications-screen.tsx) | 通过私有 HTTP 读取收件箱；语言、未读筛选和游标参与读取身份，分别呈现加载、失败与空列表 |
| [components/](components/README.md) | 标记已读、打开服务校验的目标并发布完成刷新 |

界面使用 [HTTP 运行时](../../runtime/README.md) 和共享 UI 卡片、按钮、徽标；通知内容由服务端投影提供。修改操作输入和输出时读 [原生浏览器契约](../../../../saas-server/src/contracts/browser/notifications.ts)，业务行为从 [通知领域](../../../../saas-server/src/modules/notifications/README.md) 进入。
