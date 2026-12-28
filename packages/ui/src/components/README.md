# 基础界面组件

按用途组织不含领域规则的界面原语和组合插槽。

站点、Dashboard 与 [通用组合组件](../../../saas-client/src/components/README.md) 按具体文件导入；Base UI 提供交互基础，设计系统公共 CSS 提供视觉语义。

| 路径 | 职责 |
| --- | --- |
| [actions/](actions/README.md) | 显式动作与按钮组合 |
| [content/](content/README.md) | 已净化 CMS 图标、颜色支持与导航节点视觉回退 |
| [data-display/](data-display/README.md) | 头像、状态、卡片与语义表格 |
| [feedback/](feedback/README.md) | 提示、加载反馈与 toast 宿主 |
| [forms/](forms/README.md) | 输入控件与 React Hook Form 插槽 |
| [layout/](layout/README.md) | 折叠、滚动区域与分隔 |
| [navigation/](navigation/README.md) | 路径、分页、侧栏与标签面板 |
| [overlays/](overlays/README.md) | 对话框、菜单、浮层与提示 |

选择组件与接入前提看 [生成使用索引](AGENTS.md)；props 以具体声明为准。`.xmeta.yaml` 与源码注释拥有生成依据；视觉约定见 [设计系统入口](../README.md)。
