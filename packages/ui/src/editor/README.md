# TipTap 界面基础

为富文本编辑与静态正文提供可组合的控件、节点、图形和工具。

[CMS 编辑器](../../../saas-admin/src/features/cms/_components/editor/README.md) 与 [设计工作台](../../../../tools/design-system-workbench/README.md) 组装这些实现。控件通过显式 editor prop 或 TipTap EditorContext 访问编辑器，宿主提供 Ant Design App/ConfigProvider，并通过 [EditorMessagesProvider](messages.tsx) 传入结构化标签和反馈；UI 不读取应用消息目录。

| 路径 | 职责 |
| --- | --- |
| [controls/](controls/README.md) | 编辑命令的按钮、菜单与状态派生 |
| [extensions/](extensions/README.md) | Markdown 粘贴与节点背景属性 |
| [icons/](icons/README.md) | 供语义素材绑定使用的物理 SVG |
| [nodes/](nodes/README.md) | 节点 schema、渲染和局部样式 |
| [utilities/](utilities/README.md) | 内容归一化、选区、editor 访问与错误订阅 |
| [messages.tsx](messages.tsx) | 调用方提供的 EditorMessages 标签契约与 React provider |
| [tiptap-base-extensions.ts](tiptap-base-extensions.ts) | 编辑与静态正文共用的节点扩展组合，允许宿主注入渲染变体 |
| [lowlight.ts](lowlight.ts)、[highlight-code.ts](highlight-code.ts) | 独立语法注册与高亮片段，代码指南无需加载整个编辑器 |

接入约束见 [AGENTS.md](AGENTS.md)。[公共样式](../styles/README.md) 与 [TipTap 适配资源](../adapters/tiptap/README.md) 区分正文和编辑器入口，节点 SCSS 按实际渲染位置加载。CMS 上传、媒体持久化和业务组装由管理端拥有。

节点排版由 [node.tokens.scss](nodes/node.tokens.scss) 维护共用的正文行高、块间距、标题层级、选区描边及协作状态；[内容适配入口](../adapters/tiptap/_content.tokens.scss) 按需加载它，编辑和静态正文使用同一组值。通用留白、细边和圆角复用现有设计系统与 `--tt-*` 角色。保留单位语义：段落间距是固定像素，标题与列表跟随局部字号，图片与表格留白跟随根字号；复选标记的百分比居中仍是局部几何关系。

[代码节点 tokens](nodes/code-block-node/code-block-node.tokens.scss) 拥有代码表面、椭圆圆角和排版，语法颜色引用现有[高亮调色板](../styles/content/code-highlighting.tokens.scss)。节点原有的深色 diff 配色保留局部角色，静态内容入口随后加载的共享高亮继续按原顺序覆盖它。[高亮按钮 tokens](controls/formatting/color-highlight-button/color-highlight-button.tokens.scss) 仅随控件加载，维护色块尺寸与明暗/选中边缘亮度；用户提供的颜色仍由既有运行时适配边界传入。
