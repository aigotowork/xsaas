# 配置页面容器

为配置工作区提供最小宽度与统一纵向间距。

[配置页面](<../screen.tsx>) 将 ConfigWorkspace 放入 ConfigFrame；上层 AdminPage 拥有标题和页面空间，内容读取在服务端入口。

| 路径 | 职责 |
| --- | --- |
| [config-frame.tsx](<config-frame.tsx>) | 配置工作区 children 的布局容器 |

分区和字段呈现见 [配置组件](<../_components/README.md>)；调整总体空间看 [后台布局](<../../_layouts/README.md>)。
