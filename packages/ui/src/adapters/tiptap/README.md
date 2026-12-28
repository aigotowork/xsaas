# TipTap 共享样式资源

为编辑器与已保存正文提供兼容的 `--tt-*` 变量，并单独承载编辑器动效。

[正文样式](../../styles/content/README.md) 消费内容 tokens；[CMS 编辑器](../../../../saas-admin/src/features/cms/_components/editor/README.md) 与 [设计工作台](../../../../../tools/design-system-workbench/README.md) 按需载入编辑器资源。

| 路径 | 职责 |
| --- | --- |
| [_content.tokens.scss](_content.tokens.scss) | 阅读与编辑共用的调色板、边框、选区和高亮变量 |
| [_editor.tokens.scss](_editor.tokens.scss) | 编辑器工具条、控件与动效尺度 |
| [_keyframes.scss](_keyframes.scss) | 引用编辑器 tokens 的淡入、缩放、位移和旋转关键帧 |

这些资源通过局部入口加载；保存内容变量的兼容边界见 [适配层说明](../README.md)。
