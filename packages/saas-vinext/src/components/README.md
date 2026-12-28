# 框架与纯 React 的界面接点

由应用根壳、原生认证/公开页面及生产 SPA 包装器消费。这里只适配框架导航和挂载反馈；应用自身拥有路由、消息与业务状态。

| 路径 | 职责 |
| --- | --- |
| [framework-navigation-provider.tsx](<framework-navigation-provider.tsx>) | 将 Next 路径、查询及可选字符串参数接入 ClientNavigation 端口 |
| [app-mount-loading.tsx](<app-mount-loading.tsx>) | 在根 locale 消息下呈现动态应用加载状态 |

端口定义见[ClientNavigation](<../../../saas-client/src/runtime/navigation.tsx>)；挂载选择见[应用边界设计](<../../../../docs/development/application-composition/client-and-admin.md>)。
