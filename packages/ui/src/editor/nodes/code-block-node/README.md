# 代码块节点

提供代码块排版，并为静态 HTML 输出实际的语法着色节点。

CMS 编辑器与正文入口加载 SCSS；CMS render-cms-html 使用 server-only 的 StaticCodeBlock，它复用 [共享高亮实现](../../highlight-code.ts)。

| 路径 | 职责 |
| --- | --- |
| [code-block-node.scss](code-block-node.scss) | 代码块容器与内容排版 |
| [code-block-static-extension.ts](code-block-static-extension.ts) | 把共享高亮结果填入 pre/code DOM 输出 |

颜色规则见 [内容高亮样式](../../../styles/content/README.md)；静态扩展与浏览器编辑器的注册边界见 [AGENTS.md](AGENTS.md)。
