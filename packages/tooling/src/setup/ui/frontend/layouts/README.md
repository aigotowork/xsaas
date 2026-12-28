# 初始化工作区布局

由 `WizardApp` 使用的私有布局组件，把页头、步骤导航、主体与上下文侧栏组合成同一工作区。

| 文件 | 职责 |
| --- | --- |
| [wizard-layout.tsx](wizard-layout.tsx) | `WizardLayout` 的 ReactNode 槽位与结构容器 |

布局本身不请求 setup 数据，也不执行 provider 操作；内容由[父级工作区](../README.md)传入，几何样式与 tokens 在前端根目录维护。

调整整体布局与窄屏行为前读[向导设计](../../../../../../../docs/getting-started/wizard-design.md)。
