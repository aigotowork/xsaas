# 密码重置页

承接带令牌的 `/reset-password`，校验输入后提交新密码。

服务器入口只检查令牌格式；令牌权限与有效期交给生成的 `resetPasswordAction`，客户端用共享 schema 和状态卡呈现结果。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/reset-password/page.tsx>) | 读取 token 并建立页面与元数据边界 |
| [reset-password.client.tsx](<reset-password.client.tsx>) | 双密码输入、Action 提交及完成状态 |
| [not-found.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/reset-password/not-found.tsx>) | 显示重置链接无效时的恢复入口 |
| [page.test.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/reset-password/page.test.tsx>) | 约束入口不提前判断不透明令牌的授权 |
| [server/](<server/README.md>) | 使用原生表单的 RSC 对照入口 |

输入与令牌格式见[重置 schema](<../../../../../saas-server/src/modules/identity/schemas/authentication/reset-password.schema.ts>)；后端行为见[认证设计](<../../../../../../docs/identity/authentication.md>)。
