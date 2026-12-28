# 邮件验证页

在 `/verify-email` 兑换邮件令牌；没有令牌时显示验证邮件请求表单。

客户端分别调用 `verifyEmailAction` 与 `sendVerificationAction`，使用共享校验、验证码开关和状态卡；服务端入口处理已登录用户跳转。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/verify-email/page.tsx>) | 元数据与认证页面入口 |
| [verify-email.client.tsx](<verify-email.client.tsx>) | 令牌兑换、匿名重发、等待及错误状态 |
| [not-found.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/verify-email/not-found.tsx>) | 提供验证链接不可用时的恢复操作 |

兑换输入见[验证 schema](<../../../../../saas-server/src/modules/identity/schemas/authentication/verify-email.schema.ts>)；重发边界见[重发验证测试](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/send-verification.action.test.ts>)。
