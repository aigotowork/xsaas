# Vinext 框架适配器

为应用 host 提供 Worker 分流、框架身份与请求 API、元数据、导航、Actions 和 i18n 适配。纯 React 功能通过端口接入框架，服务端领域规则保留在原生服务包。

| 路径 | 职责 |
| --- | --- |
| [src/](<src/README.md>) | Worker 与框架适配源码导航 |
| [AGENTS.md](<AGENTS.md>) | 框架/平台边界与修改入口 |
| [package.json](<package.json>) | 适配器依赖与源码导出 |
| [tsconfig.json](<tsconfig.json>) | 框架适配的 TypeScript 工程范围 |

执行边界见[渲染与导航](<../../docs/runtime/rendering-and-navigation.md>)；应用依赖方向见[应用架构](<../../docs/development/application-composition/architecture.md>)。
