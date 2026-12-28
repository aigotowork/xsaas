# 工作区页面标题

为工作区页面提供桌面与移动端均可见的侧栏触发器，以及桌面本地化面包屑。

dashboard 总览、团队、计费和营销等页面传入面包屑数据；外层 SidebarProvider 管理桌面折叠与移动抽屉，页头保留同一个原生触发器，基础外观由设计系统拥有。

| 路径 | 职责 |
| --- | --- |
| [page-header.tsx](page-header.tsx) | 按调用方的链接与文案组合页面导航标题 |
| [page-header.stories.tsx](page-header.stories.tsx) | 双视口本地化触发器可见性、桌面面包屑目标及移动端面包屑隐藏边界 |

继续阅读：[页面消费入口](../README.md)；[共享侧栏](../../shell/README.md)。
