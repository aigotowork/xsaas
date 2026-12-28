# 账户设置生产路径

为 `/settings` 及安全、会话、API/MCP 设置深层链接保留框架准入。设置表单和业务读取属于产品 SPA。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 检查会话，匿名请求转入本地化登录流程 |
| [[[...path]]/](<[[...path]]/README.md>) | 挂载同一产品应用并交给其路由 |

页面声明见[产品路由](<../../../../../../../client/src/routes.tsx>)；通用挂载见[宿主运行组件](<../../../_components/runtime/README.md>)。
