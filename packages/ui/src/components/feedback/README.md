# 反馈组件

呈现消息语义、等待状态与临时通知。

页面和站点导航组合 Alert、Skeleton 与 Spinner；Toaster 连接 sonner，并从 next-themes 读取应用主题。

| 路径 | 职责 |
| --- | --- |
| [alert.tsx](alert.tsx) | 提示容器、标题、描述与语义变体 |
| [skeleton.tsx](skeleton.tsx) | 数据待加载时的占位表面 |
| [spinner.tsx](spinner.tsx) | 可配置尺寸及显隐的加载图标 |
| [sonner.tsx](sonner.tsx) | 应用 toast 宿主及主题样式适配 |

完整导出与接入条件见 [AGENTS.md](AGENTS.md)，精确 props 看对应源码；分类导航见 [基础组件](../README.md)。
