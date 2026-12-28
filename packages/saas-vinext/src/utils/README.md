# 框架请求和页面适配

供 host 页面、布局及 Actions 调用。读取 Next 请求状态和执行本地化跳转留在这里；共享层无框架 fallback，真实 handler 外层安装完整 scope。

| 路径 | 职责 |
| --- | --- |
| [auth.ts](<auth.ts>) | 共享 current-session 的兼容导出及框架 cookie 删除 |
| [auth-redirect.ts](<auth-redirect.ts>) | 安全返回地址与页面登录/管理员跳转 |
| [request-transport.ts](<request-transport.ts>) | runWithFrameworkRequest 安装完整入口；读取最新可变 cookie，传播多条原生 Set-Cookie，保留 RSC 写入限制 |
| [cloudflare-context.ts](<cloudflare-context.ts>) | 仅在框架请求内读取转发元数据和 Worker 绑定 |
| [session.ts](<session.ts>) | 规范原生会话模型的兼容类型导出 |
| [session-user.ts](<session-user.ts>) | 规范账户/工作区身份读取的兼容导出 |
| [admin-revalidate.ts](<admin-revalidate.ts>) | 管理写入完成后的团队详情与列表缓存刷新 |
| [page-action-result.ts](<page-action-result.ts>) | 页面读取的操作策略、错误结果与登录跳转适配 |
| [i18n-metadata.ts](<i18n-metadata.ts>) | 框架 canonical、hreflang、OpenGraph 和 Markdown alternates |
| [i18n-urls.ts](<i18n-urls.ts>) | 共享 absoluteLocalizedUrl 的兼容导出 |
| [root-metadata.ts](<root-metadata.ts>) | 所选应用与 locale 的根 metadata |
| [router-refresh-loader.ts](<router-refresh-loader.ts>) | 为框架 refresh 接入并恢复加载提示 |
| `*.test.ts` | 原生身份、可变 cookie、metadata、页面结果与导航适配回归 |

实时成员与权限入口见共享 [membership](../../../saas-server/src/composition/teams/membership.ts) 和 [authority](../../../saas-server/src/composition/teams/authority.ts)，不再经框架转发。原生规则见[identity sessions](<../../../saas-server/src/modules/identity/sessions/README.md>)及[teams policy](<../../../saas-server/src/modules/teams/policy/README.md>)；平台资源见[Cloudflare runtime](<../../../saas-cloudflare/src/runtime/README.md>)。
