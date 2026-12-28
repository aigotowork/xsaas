# 公共类与显式入口

为应用公共入口、静态正文和编辑器提供按用途加载的样式。主题与 tokens 提供视觉角色，节点结构由编辑器拥有，后台布局样式由管理端维护。

| 入口 / 类 | 状态与作用 | 可调参数 |
| --- | --- | --- |
| `index.css` → `base.css` | 文字渲染、默认边框、body 表面与文字；随主题变化 | `--background`、`--foreground`、`--border` |
| `text-balance` | 平衡短段落换行；无需交互状态 | 浏览器排版 |
| `bg-grid` | 营销网格；随边框色与尺寸参数变化 | `--border`、`--grid-line-width`、`--grid-cell-size` |
| `content/content.styles.scss` | 已发布正文排版；阅读与编辑共用，显式加载 | TipTap 内容 tokens 与全站文字角色 |
| `content/code-highlighting.styles.scss` | 代码示例与编辑器的语法着色，显式加载 | 同目录 `code-highlighting.tokens.scss` |
| `vendor/scroll-fade.css` | 保留 Shadcn 上游 scroll-fade 语义与渐进增强 | 上游文档中的 `--scroll-fade-*` |

直属文件 [base.css](base.css) 和 [utilities.css](utilities.css) 由 [UI 入口](../index.css) 加载；富文本与语法着色从 [content](content/README.md) 进入，上游资源保留在 `vendor`。

后台页面与框架样式由所属 [admin layouts](../../../saas-admin/src/features/_layouts/README.md) 维护并显式导入，不进入公共首页样式。业务专属 CSS 继续紧邻其布局/组件；出现多个兼容消费者时才提升为公共类。已有组件 SCSS 的数值提示是待迁移清单，不代表已全部转换。

`vendor/scroll-fade.css` 保留来源/版本说明，不为消除 lint 改写上游算法常量。该文件是明确排除项，不允许把自写业务样式移入 vendor 来避开门控。公共类的状态样本应由同一设计系统总览消费，而非复制 CSS。
