# 共享产品客户端

提供可复用的纯 React 产品界面、HTTP 交互、会话和导航运行时。应用通过 [ProductApp](src/product-app.tsx) 传入语言、消息、路由和路径归属；Starter 的开发与生产挂载共用 [app.tsx](../../apps/starter/client/src/app.tsx)。

| 入口 | 职责 |
| --- | --- |
| [src](src/README.md) | 共享应用组合与各源码层入口 |
| [features](src/features/README.md) | 工作区、账单、团队、账户、通知及认证表单 |
| [runtime](src/runtime/README.md) | React Router 适配、HTTP 生命周期、共享刷新、会话与公开配置 |
| [hooks](src/hooks/README.md) | 表单反馈、登录后导航、离页保护与浏览器生命周期 |
| [components](src/components/README.md) | 可复用的局部交互和展示 |
| [AGENTS](AGENTS.md) | 修改边界与维护规则 |

浏览器调用选定应用的 `generated/browser` 投影，复用原生契约、校验和授权。框架导航由主机注入，业务能力和最终权限由服务端拥有。共享 UI 的品牌、校验翻译和编辑器标签通过显式 Provider 传入，详见 [UI](../ui/README.md)。
