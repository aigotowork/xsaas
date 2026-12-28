# 服务端密码重置示例

以 RSC 和浏览器原生表单呈现可工作的 `/reset-password/server` 重置流程。页面调用同一生成 resetPasswordAction，使用本地化重定向表达成功或可恢复失败。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 字段渲染、提交校验、原生 Action 与结果跳转 |

常规浏览器入口见[密码重置页](<../README.md>)；共用输入声明见[重置 schema](<../../../../../../../../../packages/saas-server/src/modules/identity/schemas/authentication/reset-password.schema.ts>)。
