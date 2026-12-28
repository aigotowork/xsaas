# 组件交互样本

由父级 `catalog.ts` 引用，按生产组件分类导出 preview 映射。每个样本直接使用真实组件，本地回调只更新展示状态。

| 文件 | 样本职责 |
| --- | --- |
| [actions.tsx](actions.tsx) | 按钮、按钮组和光泽操作 |
| [content.tsx](content.tsx) | CMS 图标颜色、重复渐变 SVG 与导航节点回退 |
| [data-display.tsx](data-display.tsx) | 徽标、头像、卡片与表格信息 |
| [feedback.tsx](feedback.tsx) | Alert、Skeleton、Spinner 与 Toast |
| [forms.tsx](forms.tsx) | 输入、选择、校验与开关状态 |
| [layout.tsx](layout.tsx) | 折叠、滚动区与分隔 |
| [navigation.tsx](navigation.tsx) | 面包屑、分页、侧栏、Base UI Tab 与 AntD 原生标签集合 |
| [overlays.tsx](overlays.tsx) | Dialog、菜单、Popover、Tooltip 与命令选择 |

portal 样本通过父级 `preview-theme.tsx` 继承画布主题。分类与源码映射见[组件画布](../README.md)，精确 Props 归生产组件声明。

CMS 图标使用此处固定的可信 SVG，不接收上传内容或访问网络；颜色覆盖引用当前画布 token，页面／分组回退与每份 SVG 的 ID 隔离由生产组件实现。说明文字归工作台本地样本，不引入业务消息或服务依赖。

AntdTabs 样本由本地 ConfigProvider 将正文及各标签文字状态接到画布 `--foreground`、选择指示线接到 `--primary`，由 App 承载当前 mode/draft 的变量；保留原生焦点、下划线、键盘和禁用语义。此处展示 CSS token 画布，后台 Console 的独立 AntD palette 仍归其生产 provider。
