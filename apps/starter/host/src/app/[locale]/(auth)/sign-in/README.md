# 登录框架入口

为 `/sign-in` 提供本地化元数据、同源返回地址规范化和已登录用户跳转。交互表单由共享认证功能提供；密码登录策略只有服务端领域的一份实现。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 会话与安全返回地址处理后挂载共享表单 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 登录页分享图片 |
| [sign-in-auth.ts](<sign-in-auth.ts>) | 原生密码登录策略的兼容导出 |
| [sign-in-auth.test.ts](<sign-in-auth.test.ts>) | 通过兼容入口覆盖原生登录策略 |

表单见[共享登录功能](<../../../../../../../../packages/saas-client/src/features/auth/sign-in/README.md>)；策略见[password-sign-in](<../../../../../../../../packages/saas-server/src/modules/identity/auth/password-sign-in.ts>)。
