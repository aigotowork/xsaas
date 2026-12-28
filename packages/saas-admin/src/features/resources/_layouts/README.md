# 资源目录布局

排列资源目录的来源说明、URL 筛选和资源结果。

[ResourcesWorkspace](<../resources-workspace.tsx>) 提供 header/filters/children；布局只组织内容区，筛选状态在工作区，资源读取在服务端页面。

| 路径 | 职责 |
| --- | --- |
| [resources-frame.tsx](<resources-frame.tsx>) | 目录三个内容区域及纵向间距 |
| [resources-frame.tokens.scss](<resources-frame.tokens.scss>) | 目录筛选与技术详情的本地列宽及响应式边界 |

改变筛选读 [工作区实现](<../resources-workspace.tsx>)；资源来源见 [资源目录入口](<../README.md>)。
