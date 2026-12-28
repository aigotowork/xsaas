# 工作台画布模块

由 [shell](../shell/README.md)组合的私有画布，接收同一主题和 token 上下文；具体组件与资源仍从生产设计系统导入。

| 目录 | 职责 |
| --- | --- |
| [foundations/](foundations/README.md) | 生产 token catalog、草稿校验与基础视觉比较 |
| [components/](components/README.md) | 真实基础组件及交互状态预览 |
| [recipes/](recipes/README.md) | 公共 CSS 类、后台样式和滚动变体样本 |
| [editor/](editor/README.md) | 真实 TipTap 控件、节点、图标和静态渲染样本 |
| [assets/](assets/README.md) | canonical 资产目录与风格/模式检视 |
| [motion/](motion/README.md) | 基础画布内的动效重放与时间线 |

模块共享输入见 [module-contract.ts](../module-contract.ts)，整体能力和采用限制见[工作台入口](../../README.md)。
