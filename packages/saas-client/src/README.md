# 产品浏览器能力

为应用组合提供纯 React 产品界面、HTTP 交互和浏览器状态。应用选择路由、语言与品牌；服务端原生契约和服务拥有校验、准入与业务规则。

| 路径 | 职责 |
| --- | --- |
| [product-app.tsx](product-app.tsx) | 组合翻译、主题、验证、React Router、查询状态与导航适配，接收应用提供的路由 |
| [features/](features/README.md) | 账户、工作区、账单、认证、通知及共享交互 |
| [runtime/](runtime/README.md) | HTTP 生命周期、完成刷新、会话、公开配置、导航和静态资源缓存 |
| [hooks/](hooks/README.md) | 操作反馈、会话协调、离页保护与浏览器测量 |
| [components/](components/README.md) | 确认、复制、相对时间和空态等跨场景组合 |

浏览器操作消费所选应用的 `generated/browser`，框架导航从运行时端口注入。基础视觉与编辑器由 [UI](../../ui/README.md) 提供；修改依赖边界先读 [包维护入口](../AGENTS.md)。
