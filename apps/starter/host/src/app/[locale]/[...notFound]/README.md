# 本地化未知路径落点

承接没有其他页面匹配的本地化 URL，并进入共享 HTTP 404 恢复页面。

App Router 选择 catch-all 页面后，入口直接调用 notFound；错误展示由上级边界负责。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 触发框架 notFound 边界 |

共享恢复展示见[locale not-found](<../not-found.tsx>)；匹配与语言边界见[i18n 路由](<../../../../../../../docs/i18n/routing.md>)。
