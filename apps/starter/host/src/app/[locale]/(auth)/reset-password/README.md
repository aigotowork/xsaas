# 密码重置页面

为原生不透明重置 token 提供表单页面。页面只检查 token 输入形状；有效性与消费由提交操作判定，避免在页面加载时读取第二套凭证存储。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | token 输入边界、本地化元数据与共享表单 |
| [not-found.tsx](<not-found.tsx>) | 不合格输入的本地化恢复界面 |
| [page.test.tsx](<page.test.tsx>) | 不透明凭证透传及缺失/超长输入回归 |
| [server/](<server/README.md>) | 使用原生表单提交的 RSC 对照入口 |

客户端交互见[共享重置功能](<../../../../../../../../packages/saas-client/src/features/auth/reset-password/README.md>)；输入声明见[重置 schema](<../../../../../../../../packages/saas-server/src/modules/identity/schemas/authentication/reset-password.schema.ts>)。
