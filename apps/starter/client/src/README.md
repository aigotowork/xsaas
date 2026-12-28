# Starter 产品组合

选择产品路由、消息和品牌，供独立 Vite 与生产主机挂载同一 React 应用。共享交互留在 saas-client；业务数据通过所选应用生成的 HTTP 投影取得，生产入口准入由主机负责。

| 路径 | 职责 |
| --- | --- |
| [app.tsx](app.tsx) | 加载所选语言的产品消息，注入品牌几何并组合共享 ProductApp；拒绝过期语言加载结果 |
| [routes.tsx](routes.tsx) | 选择工作区、团队、账单、活动、通知和设置页面，以及独立入口所需认证表单；声明产品路径归属和未知路由恢复 |
| [theme.css](theme.css) | 导入 UI 公共样式，声明应用与共享客户端的 Tailwind 源码范围 |

启动环境见 [dev](../dev/README.md)，完整路由导航见 [客户端入口](../README.md)。修改刷新、会话或路由适配先读 [共享运行时](../../../../packages/saas-client/src/runtime/README.md)；可复用特性见 [客户端能力](../../../../packages/saas-client/src/features/README.md)。
