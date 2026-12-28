# CMS 宿主回归入口

保留原 CMS 版本操作的宿主侧回归位置。CMS 集合、编辑、媒体、标签与导航界面已由后台应用路由和共享功能组装。

| 路径 | 职责 |
| --- | --- |
| [_actions/](<_actions/README.md>) | 原生版本操作的能力拒绝和写后缓存报告回归 |

界面从[共享 CMS 功能](<../../../../../../../../../../packages/saas-admin/src/features/cms/README.md>)进入；生产路径由[Admin catch-all](<../[[...path]]/README.md>)承接。
