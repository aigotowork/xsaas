# 邮箱验证框架入口

为 `/verify-email` 提供本地化元数据与验证状态界面。已有且邮箱已验证的会话沿应用登录后目标跳转，其他状态由共享验证功能呈现。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 读取新鲜会话并挂载共享验证界面 |
| [not-found.tsx](<not-found.tsx>) | 验证流程的本地化恢复展示 |

表单与反馈见[共享邮箱验证功能](<../../../../../../../../packages/saas-client/src/features/auth/verify-email/README.md>)；邮件操作回归见[send-verification 测试](<../send-verification.action.test.ts>)。
