# Starter Admin 组合

本目录选择 starter 安装的共享管理功能，提供开发启动器与生产宿主共用的 `StarterAdminApp({locale})`。共享包持有管理外壳、路由生命周期和业务界面；本应用持有功能选择与产品能力输入。

| 文件 | 职责与协作者 |
| --- | --- |
| [app.tsx](app.tsx) | 将 URL locale、所选功能及产品 `CMS_ENABLED` 投影传给共享 `AdminApp`，同时加载主题样式 |
| [routes.tsx](routes.tsx) | 选择 identity、billing、CMS、support、discovery、platform 六个贡献；增加本产品管理页面从这里进入 |
| [theme.css](theme.css) | 引入共享 UI 样式，并声明 Admin、client、UI 及本目录的 Tailwind 源码扫描范围 |

[开发启动器](../dev/README.md) 创建独立 React root；生产宿主在管理员准入后直接渲染应用组件。页面和菜单由同一份功能贡献派生，操作授权仍由真实 cookie HTTP 的服务端实现负责。共享接口见 [composition](../../../../packages/saas-admin/src/composition/README.md)，返回 [应用入口](../README.md)。
