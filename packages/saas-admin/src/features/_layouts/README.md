# 管理控制台布局

定义后台外壳和页面的展示合同，统一导航区域、页面标题、面包屑和内容空间。

[AdminShell](<../_components/admin-sidebar.tsx>) 使用控制台布局；领域路由用 AdminPage 包裹服务端业务内容，并由 console provider 提供 AntD 环境。

| 路径 | 职责 |
| --- | --- |
| [admin-console.layout.tsx](<admin-console.layout.tsx>) | ProLayout 外壳、工具区与窄屏导航 Drawer |
| [admin-console.styles.css](<admin-console.styles.css>) | 控制台外壳与响应式导航样式 |
| [admin-page.layout.tsx](<admin-page.layout.tsx>) | PageContainer 标题、面包屑和页面变体 |
| [admin-page.styles.scss](<admin-page.styles.scss>) | 列表、详情、编辑、工作台的空间样式 |
| [contracts.ts](<contracts.ts>) | AdminPage 的区域与展示属性合同 |
| [admin-page.layout.test.tsx](<admin-page.layout.test.tsx>) | 标题、主区域、面包屑和页面变体回归 |

选页面模式读 [后台设计](<../../../../../docs/admin-console/README.md>)；外壳上下文见 [console 组件](<../_components/console/README.md>)。
