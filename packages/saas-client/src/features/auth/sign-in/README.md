# 登录页与密码登录适配

提供 `/sign-in` 的密码、SSO 和 Passkey 登录体验，并保留认证后的安全跳转及语言交接。

生产页面在服务端处理 redirect 与已有会话；纯 React 表单消费生成的 HTTP `signInAction`。原生 identity procedure 直接调用共享 [密码登录策略](../../../../../saas-server/src/modules/identity/auth/password-sign-in.ts)，处理认证、限流与新会话读取；主机的 `sign-in-auth.ts` 保留为同一策略的命名导出。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-in/page.tsx>) | 页面元数据、安全跳转和已登录重定向 |
| [sign-in.client.tsx](<sign-in.client.tsx>) | 密码表单与登录方式组合 |
| [passkey-button.tsx](<passkey-button.tsx>) | 调用 authClient Passkey 并交接首选语言 |
| [sign-in-auth.ts](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-in/sign-in-auth.ts>) | 主机对共享密码登录策略的命名导出 |
| [sign-in-auth.test.ts](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-in/sign-in-auth.test.ts>) | 覆盖新 cookie 会话、邮箱归一化、语言与错误 |
| [opengraph-image.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/sign-in/opengraph-image.tsx>) | 登录页的分享图片入口 |

HTTP 与 Action 共用的绑定见 [identity procedure](<../../../../../saas-server/src/runtime/http/browser/operations/identity.ts>)；身份流程见 [认证设计](<../../../../../../docs/identity/authentication.md>)。
