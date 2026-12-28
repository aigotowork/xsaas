# 认证框架页面

保留登录、注册、找回密码、邮箱验证和团队邀请的生产页面及回调路径。元数据、原生准入与返回地址处理由页面负责，共享 React 功能拥有交互表单。

布局在 auth 消息范围内供应表单验证反馈和站点外壳；框架导航适配由根宿主提供。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 认证消息、验证反馈与无页脚外壳 |
| [sign-in/](<sign-in/README.md>) | 登录返回地址及共享登录表单 |
| [sign-up/](<sign-up/README.md>) | 注册入口和原生操作回归 |
| [forgot-password/](<forgot-password/README.md>) | 密码重置邮件请求入口 |
| [reset-password/](<reset-password/README.md>) | 重置 token 输入边界和表单入口 |
| [verify-email/](<verify-email/README.md>) | 邮箱验证状态入口 |
| [team-invite/](<team-invite/README.md>) | 邀请 token 与登录返回路径 |
| [send-verification.action.test.ts](<send-verification.action.test.ts>) | 原生验证邮件操作的隔离回归 |

表单实现从[共享认证功能](<../../../../../../../packages/saas-client/src/features/auth/README.md>)进入；身份策略从[identity 领域](<../../../../../../../packages/saas-server/src/modules/identity/README.md>)进入。
