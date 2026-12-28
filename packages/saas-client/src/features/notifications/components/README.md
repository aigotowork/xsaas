# 通知阅读操作

为个人收件箱提供标记已读和打开关联业务的交互。

父页面提供通知 ID 和服务校验过的可选目标；按钮先调用生成 `markNotificationReadAction`，成功后执行跳转并刷新。

| 路径 | 职责 |
| --- | --- |
| [read-notification-button.tsx](read-notification-button.tsx) | 提交阅读状态、显示进度和失败反馈 |
| [read-notification-button.stories.tsx](read-notification-button.stories.tsx) | 标记、提交后导航、等待期间保护、失败与宿主默认拒绝隔离 |

继续阅读：[个人收件箱](../README.md)；[通知规则](../../../../../saas-server/src/modules/notifications/README.md)。
