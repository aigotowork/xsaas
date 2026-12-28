# Starter 管理应用

`src/app.tsx` 的 `StarterAdminApp({ locale })` 是独立 Vite 与生产 Vinext 宿主共用的纯 React 入口。`src/routes.tsx` 选择共享管理功能，也可追加本产品的管理 screens；开发启动器只在 `dev/main.tsx` 调用 `createRoot`。

| 直接入口 | 职责 |
| --- | --- |
| [src](src/README.md) | 应用组件、功能选择和主题扫描范围 |
| [dev](dev/README.md) | 独立页面的 React root 和 URL locale 启动 |
| [index.html](index.html) | 提供 `#root` 并加载开发入口 |
| [vite.config.ts](vite.config.ts) | 选定应用上下文、端口/输出、HTTP 代理、宿主文档跳转与可选 Inspection |
| [package.json](package.json)、[tsconfig.json](tsconfig.json) | 工具域维护的依赖和类型项目边界 |
| [AGENTS](AGENTS.md) | 本应用的修改与协作约束 |

应用保留 `/admin/...` 深链与默认语言省略规则。页面和操作通过同源 cookie HTTP 访问真实 host；Vite 的代理保留浏览器的 Host/Origin。数据库 Studio、邮件正文和原生认证保持自己的协议。开发与构建目标通过 [应用上下文](../../../packages/tooling/src/application/context.mjs) 显式选择，端口和输出目录按应用隔离。

完整功能边界见 [共享 Admin](../../../packages/saas-admin/README.md)。当前迁移与待执行验证见 [Admin task](../../../.controller/application-composition/xsaasr-1/tasks/admin.md)。本域未执行测试或构建；真实 cookie/Origin、深链、语言、草稿保护和资源加载由集成负责人统一验证。
