# 动作组件

为显式操作提供按钮语义、视觉变体与成组排布。

站点导航和通用复制/确认组件消费 Button；按钮交互复用 Base UI，动画按钮使用 Motion。

| 路径 | 职责 |
| --- | --- |
| [button.tsx](button.tsx) | 基础按钮、variant/size 与 render 组合契约 |
| [button-group.tsx](button-group.tsx) | 相关按钮的横向或纵向成组容器 |
| [shiny-button.tsx](shiny-button.tsx) | 带扫光动画的按钮表现 |
| [button-group.stories.tsx](button-group.stories.tsx) | 成组操作、原生禁用按钮、等待/失败/重试与可撤销 toast；只修改本地 fixture |

ShinyButton 保留原生按钮的 `type`、`disabled` 等属性，同时接受 Motion 属性；调用方拥有等待状态和操作结果。

完整导出与接入条件见 [AGENTS.md](AGENTS.md)，精确 props 看对应源码；分类导航见 [基础组件](../README.md)。
