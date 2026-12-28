# Token 视觉样本

由基础画布和 shell 检查器共用，将当前 token 表达式放入真实 CSS 属性，展示颜色、留白、尺寸、圆角和文字效果。

| 文件 | 职责 |
| --- | --- |
| [token-visual.tsx](token-visual.tsx) | 按视觉类型组合被动样本，支持紧凑检查器模式 |
| [presentation.ts](presentation.ts) | 用途分类、样本类型、标签和配色对照元数据 |
| [use-length.ts](use-length.ts) | 用实际布局与 ResizeObserver 测量 CSS 长度及可用宽度 |
| [visuals.scss](visuals.scss)、[visuals.tokens.scss](visuals.tokens.scss) | 样本几何与局部变量 |

父级提供完整主题变量上下文；样本不拥有草稿或可聚焦控件。token 定义与引用校验见[基础模块](../README.md)，整体交互见[工作台入口](../../../../README.md)。
