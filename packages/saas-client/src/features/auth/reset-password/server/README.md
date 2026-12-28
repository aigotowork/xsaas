# 原生表单重置示例

提供 `/reset-password/server`，示范无需客户端 React 状态的密码重置页面。

RSC 页面使用本地 submit Server Action 解析 FormData，调用同一生成的 `resetPasswordAction`，再通过本地化跳转呈现成功或错误。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../../apps/starter/host/src/app/[locale]/(auth)/reset-password/server/page.tsx>) | 原生表单、共享校验、提交与查询状态反馈 |

常规交互入口见[上级密码重置页](<../README.md>)；渲染边界见[渲染与导航](<../../../../../../../docs/runtime/rendering-and-navigation.md>)。
