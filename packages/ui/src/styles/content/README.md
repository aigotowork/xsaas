# 富文本与代码阅读样式

显式提供已发布富文本的排版，以及阅读和编辑共用的语法着色。

CMS HTML body 与博客页导入正文入口；编辑器与 Agent 连接指南可单独导入代码高亮。节点排版来自 editor/nodes，颜色来自内容 tokens 和主题。

| 路径 | 职责 |
| --- | --- |
| [content.styles.scss](content.styles.scss) | 汇入 TipTap 内容 tokens、节点排版与高亮，并对齐正文主题色 |
| [code-highlighting.styles.scss](code-highlighting.styles.scss) | hljs token 类的明暗着色及普通代码示例作用域 |
| [code-highlighting.tokens.scss](code-highlighting.tokens.scss) | 语法 token 配色与相关设计值 |

节点行为见 [节点入口](../../editor/nodes/README.md)；全局与显式导入边界见 [公共样式](../README.md)。
