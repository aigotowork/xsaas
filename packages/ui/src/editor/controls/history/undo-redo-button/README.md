# 撤销与重做按钮

执行当前 editor 可用的 undo/redo 命令。

读取宿主已注册的历史能力，随 editor 状态更新命令可用性。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 组件、hook 与历史命令导出 |
| [undo-redo-button.tsx](undo-redo-button.tsx) | 动作按钮及快捷键徽标 |
| [use-undo-redo.ts](use-undo-redo.ts) | 动作映射、快捷键与历史命令状态 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
