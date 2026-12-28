# 工作台组合与检查器

浏览器入口挂载 `DesignSystemWorkbench`，由 shell 拥有模块导航、主题/模式、草稿覆盖、token 检查器和导入导出状态。

| 文件 | 职责 |
| --- | --- |
| [workbench.tsx](workbench.tsx) | 组合真实模块、保留已访问画布并管理草稿生命周期 |
| [token-editor.tsx](token-editor.tsx) | 当前 token 的颜色、长度、单位和 CSS 值编辑 |
| [module-overview.tsx](module-overview.tsx) | 总览中的模块地图和跳转 |
| [workbench.scss](workbench.scss)、[workbench.tokens.scss](workbench.tokens.scss) | 工作区、导航、画布和检查器样式 |
| [overview.scss](overview.scss)、[overview.tokens.scss](overview.tokens.scss) | 模块总览样式 |

模块输入见 [module-contract.ts](../module-contract.ts)，具体画布从[modules](../modules/README.md)进入。草稿合法性由 foundations catalog 校验；整体交互边界从[工作台入口](../../README.md)进入。
