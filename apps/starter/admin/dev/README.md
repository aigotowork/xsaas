# Admin 开发启动器

本目录只负责独立 Vite 页面启动。[main.tsx](main.tsx) 查找 HTML 的 `#root`，通过共享 `splitLocalePrefix` 读取当前 URL 语言，再用 `createRoot` 挂载 `StarterAdminApp`。

入口来自 [index.html](../index.html)，服务端口、HTTP 代理和可选 Inspection 由 [vite.config.ts](../vite.config.ts) 配置。功能选择和主题属于 [src](../src/README.md)，管理行为属于 [共享 Admin](../../../../packages/saas-admin/README.md)。生产宿主直接渲染同一个应用组件，不导入此启动器或创建第二个 React root。

返回 [应用入口](../README.md)。
