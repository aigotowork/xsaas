# OAuth 同意页面

解析客户端授权请求，展示身份、权限与连接替换提示，并提交允许或拒绝决定。

OAuth 客户端将用户带到本页；页面通过 application OAuth service 校验请求并预览 grant 上限影响，客户端使用生成的 consent Actions 提交决定或管理员核验。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../apps/starter/host/src/app/[locale]/(app)/oauth/authorize/page.tsx>) | 保留授权查询、登录恢复、请求校验与连接替换预览 |
| [consent.client.tsx](consent.client.tsx) | 展示客户端与 scope，处理同意、拒绝和切换账号 |
| [admin-verify-prompt.client.tsx](admin-verify-prompt.client.tsx) | 管理员补充客户端核验后刷新授权页 |

继续阅读：[授权服务与选择器](../../../../saas-server/src/modules/oauth/README.md)；[同意操作契约](../../../../saas-server/src/contracts/authentication/README.md)。
