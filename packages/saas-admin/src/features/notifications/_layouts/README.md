# 通知页面容器

为通知编辑、历史和详情提供统一纵向排列与最小宽度。

通知首页与单条详情页将业务组件放入 NotificationFrame；上层 AdminPage 拥有页面标题和外部空间，本目录不读取发布数据。

| 路径 | 职责 |
| --- | --- |
| [notification-frame.tsx](<notification-frame.tsx>) | 通知 children 的纵向布局 |

区块交互见 [通知组件](<../_components/README.md>)；页面入口与服务关系见 [通知管理](<../README.md>)。
